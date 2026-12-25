#!/usr/bin/env python3
"""
File: catalog/scripts/build_base_1.py
Step 1 of the catalog build pipeline:
Reads the manually-scraped Mister Horse Excel workbook (read-only) and produces:
  1. catalog/misterhorse-catalog-canonical.xlsx  (copy with 7 canonical columns appended)
  2. catalog/base/01-<slug>.json .. 19-<slug>.json  (all 11,127 rows normalized)
  3. catalog/base/master-index.json  (summary index across all 19 packs and 3 groups)

Called by: npm run build:catalog
Calls: openpyxl (stdlib json, os, re, collections)
"""

import collections
import json
import os
import re
import sys
import openpyxl

DEFAULT_SOURCE_XLSX = "/Users/walikhan/.gemini/antigravity/brain/9db0387b-65e1-4e51-b348-276d037cd5d9/.user_uploaded/media_1798211788909_4a20eeb5.xlsx"

# Sheet index (1-based) to canonical category group mapping
ANIMATION_PRESET_SHEETS = {1, 2, 3}
MOTION_TEMPLATE_SHEETS = {4, 5, 9, 11, 12, 13}
VISUAL_ASSET_SHEETS = {6, 7, 8, 10, 14, 15, 16, 17, 18, 19}

# Sheets where Excel columns 'ease' and 'ease_option' actually carry easing hints
EASING_SHEETS = {2, 3}

# Sheets where Excel columns 'ease' and 'ease_option' carry hierarchy level_4 / level_5
TAXONOMY_OVERLOAD_SHEETS = {1, 6, 7, 10, 15}


def clean_text(value):
    if value is None:
        return ""
    text = str(value).strip()
    if text == "None":
        return ""
    return text


def get_category_group(sheet_index):
    if sheet_index in ANIMATION_PRESET_SHEETS:
        return "animation-presets"
    elif sheet_index in MOTION_TEMPLATE_SHEETS:
        return "motion-templates"
    elif sheet_index in VISUAL_ASSET_SHEETS:
        return "visual-assets"
    return "visual-assets"


def infer_variant_tag(sheet_index, sub_type, effect_type, ease_raw, ease_option_raw, effect_name, url):
    tags = []
    combined_lower = (sub_type + " " + effect_type + " " + ease_raw + " " + ease_option_raw + " " + effect_name).lower()
    url_lower = url.lower()

    if "betacam" in combined_lower and "vhs" not in effect_name.lower():
        if "betacam" in effect_name.lower() or "betacam" in ease_raw.lower():
            tags.append("betacam")
    elif "vhs" in ease_raw.lower():
        tags.append("vhs")

    if sheet_index == 15:
        if ease_raw.lower() == "animated":
            tags.append("animated")
        elif ease_raw.lower() == "static":
            tags.append("static")

    if ease_option_raw.lower() == "v2" or " v2" in effect_name.lower():
        tags.append("v2")

    if sheet_index in {2, 3, 13}:
        if "overshoot" in combined_lower:
            tags.append("overshoot")
        elif "bounce" in combined_lower:
            tags.append("bounce")
        elif "flickering" in combined_lower:
            tags.append("flickering")
        elif "linear" in combined_lower:
            tags.append("linear")
        elif "ease" in ease_raw.lower() or "ease" in ease_option_raw.lower():
            tags.append("ease")

    if sheet_index == 17:
        tags.append("edgy")
    elif sheet_index == 18:
        tags.append("outlined")
    elif sheet_index == 19:
        tags.append("colorful")

    if sheet_index == 2 and "3d" in sub_type.lower():
        tags.append("3d")
    elif sheet_index == 3 and "3d" in effect_name.lower():
        tags.append("3d")
    elif sheet_index == 5:
        tags.append("3d")

    if "vhs-and-betacam" in url_lower and len(tags) == 0:
        if "betacam" in effect_name.lower():
            tags.append("betacam")
        elif "vhs" in effect_name.lower():
            tags.append("vhs")

    # Preserve order without duplicates
    seen = set()
    unique_tags = []
    for tag in tags:
        if tag not in seen:
            seen.add(tag)
            unique_tags.append(tag)
    return ",".join(unique_tags)


def build_display_name(raw_name, sub_type, effect_type, level_4, level_5, easing_hint, serial, name_is_duplicate, context_is_duplicate):
    base_name = clean_text(raw_name)
    if base_name == "":
        base_name = "Untitled Effect"

    if not name_is_duplicate:
        return base_name

    parts = []
    if sub_type != "":
        parts.append(sub_type)
    if effect_type != "" and effect_type.lower() != sub_type.lower():
        parts.append(effect_type)
    if level_4 != "" and level_4.lower() != effect_type.lower():
        parts.append(level_4)
    if level_5 != "" and level_5.lower() != level_4.lower():
        parts.append(level_5)
    if easing_hint != "":
        parts.append(easing_hint)

    context = " / ".join(parts)
    if context == "":
        context = "Variant"

    if context_is_duplicate:
        context = context + " #" + str(serial)

    return base_name + " (" + context + ")"


def make_pack_slug(sheet_name):
    slug = sheet_name.strip().lower()
    slug = re.sub(r"[^a-z0-9]+", "-", slug)
    slug = slug.strip("-")
    return slug


def main():
    source_path = DEFAULT_SOURCE_XLSX
    if len(sys.argv) > 1:
        source_path = sys.argv[1]

    if not os.path.exists(source_path):
        print("ERROR: Source Excel file not found: " + source_path, file=sys.stderr)
        sys.exit(1)

    script_dir = os.path.dirname(os.path.abspath(__file__))
    catalog_dir = os.path.dirname(script_dir)
    base_dir = os.path.join(catalog_dir, "base")
    os.makedirs(base_dir, exist_ok=True)

    out_xlsx_path = os.path.join(catalog_dir, "misterhorse-catalog-canonical.xlsx")

    # Step 1: Load the source workbook in read-only mode so the original is never touched.
    source_wb = openpyxl.load_workbook(source_path, read_only=True, data_only=True)
    # Step 2: Create a fresh output workbook for the canonical copy.
    out_wb = openpyxl.Workbook()
    default_ws = out_wb.active
    out_wb.remove(default_ws)

    pack_summaries = []
    group_counts = {
        "animation-presets": 0,
        "motion-templates": 0,
        "visual-assets": 0,
    }
    total_rows = 0

    for sheet_index, sheet_name in enumerate(source_wb.sheetnames, start=1):
        source_ws = source_wb[sheet_name]
        raw_rows = list(source_ws.iter_rows(values_only=True))
        if len(raw_rows) == 0:
            continue

        orig_headers = [clean_text(h) for h in raw_rows[0][:11]]
        data_rows = []
        for row in raw_rows[1:]:
            if row is not None and any(cell is not None for cell in row[:11]):
                data_rows.append(row[:11])

        pack_slug = make_pack_slug(sheet_name)
        category_group = get_category_group(sheet_index)

        # First pass: count duplicate effect_name and (effect_name, context) occurrences in this sheet
        name_counts = collections.Counter()
        context_counts = collections.Counter()
        prepared = []

        for row in data_rows:
            source_id = int(row[0])
            category_label = clean_text(row[1])
            type_count = row[2]
            sub_type = clean_text(row[3])
            effect_count = row[4]
            effect_type = clean_text(row[5])
            serial = int(row[6]) if row[6] is not None and str(row[6]).strip() != "" else 0
            ease_raw = clean_text(row[7])
            ease_option_raw = clean_text(row[8])
            effect_name = clean_text(row[9])
            url = clean_text(row[10])

            level_4 = ""
            level_5 = ""
            easing_hint = ""
            if sheet_index in TAXONOMY_OVERLOAD_SHEETS:
                level_4 = ease_raw
                level_5 = ease_option_raw
            elif sheet_index in EASING_SHEETS:
                if ease_raw != "" and ease_option_raw != "":
                    # Keep both when sheet 2 stores e.g. "Around Distant Null Backward" + "Ease"
                    if ease_raw.lower() in {"ease", "bounce", "overshoot", "flickering", "basic", "linear"}:
                        easing_hint = ease_raw
                        level_4 = ease_option_raw
                    else:
                        level_4 = ease_raw
                        easing_hint = ease_option_raw
                elif ease_raw != "":
                    if ease_raw.lower() in {"ease", "bounce", "overshoot", "flickering", "basic", "linear"}:
                        easing_hint = ease_raw
                    else:
                        level_4 = ease_raw
                elif ease_option_raw != "":
                    easing_hint = ease_option_raw

            parts = []
            if sub_type != "":
                parts.append(sub_type)
            if effect_type != "" and effect_type.lower() != sub_type.lower():
                parts.append(effect_type)
            if level_4 != "" and level_4.lower() != effect_type.lower():
                parts.append(level_4)
            if level_5 != "" and level_5.lower() != level_4.lower():
                parts.append(level_5)
            if easing_hint != "":
                parts.append(easing_hint)
            context_key = " / ".join(parts)

            name_counts[effect_name.lower()] += 1
            context_counts[(effect_name.lower(), context_key.lower())] += 1

            prepared.append({
                "orig_row": list(row),
                "source_id": source_id,
                "category_label": category_label,
                "type_count": type_count,
                "sub_type": sub_type,
                "effect_count": effect_count,
                "effect_type": effect_type,
                "serial": serial,
                "ease_raw": ease_raw,
                "ease_option_raw": ease_option_raw,
                "effect_name": effect_name,
                "url": url,
                "level_4": level_4,
                "level_5": level_5,
                "easing_hint": easing_hint,
                "context_key": context_key,
            })

        # Create output Excel sheet with original 11 columns + 7 canonical columns
        out_ws = out_wb.create_sheet(title=sheet_name)
        new_headers = orig_headers + [
            "catalog_id",
            "category_group",
            "display_name",
            "variant_tag",
            "level_4",
            "level_5",
            "easing_hint",
        ]
        out_ws.append(new_headers)

        items = []
        min_id = None
        max_id = None
        category_label_first = ""

        for entry in prepared:
            source_id = entry["source_id"]
            if min_id is None or source_id < min_id:
                min_id = source_id
            if max_id is None or source_id > max_id:
                max_id = source_id
            if category_label_first == "":
                category_label_first = entry["category_label"]

            catalog_id = "mh_" + str(source_id).zfill(5)
            name_is_dup = name_counts[entry["effect_name"].lower()] > 1
            ctx_is_dup = context_counts[(entry["effect_name"].lower(), entry["context_key"].lower())] > 1
            display_name = build_display_name(
                entry["effect_name"],
                entry["sub_type"],
                entry["effect_type"],
                entry["level_4"],
                entry["level_5"],
                entry["easing_hint"],
                entry["serial"],
                name_is_dup,
                ctx_is_dup,
            )
            variant_tag = infer_variant_tag(
                sheet_index,
                entry["sub_type"],
                entry["effect_type"],
                entry["ease_raw"],
                entry["ease_option_raw"],
                entry["effect_name"],
                entry["url"],
            )

            locator_key = entry["url"] + "|" + entry["level_4"] + "|" + str(entry["serial"])
            item_obj = {
                "catalog_id": catalog_id,
                "source_id": source_id,
                "pack_slug": pack_slug,
                "category_group": category_group,
                "effect_name": entry["effect_name"],
                "display_name": display_name,
                "variant_tag": variant_tag,
                "hierarchy": {
                    "level_1": entry["category_label"],
                    "level_2": entry["sub_type"],
                    "level_3": entry["effect_type"],
                    "level_4": entry["level_4"],
                    "level_5": entry["level_5"],
                },
                "easing_hint": entry["easing_hint"],
                "reference": {
                    "url": entry["url"],
                    "serial": entry["serial"],
                    "locator_key": locator_key,
                },
                "status": "unverified",
            }
            items.append(item_obj)

            out_ws.append(entry["orig_row"] + [
                catalog_id,
                category_group,
                display_name,
                variant_tag,
                entry["level_4"],
                entry["level_5"],
                entry["easing_hint"],
            ])

        json_file_name = str(sheet_index).zfill(2) + "-" + pack_slug + ".json"
        json_file_path = os.path.join(base_dir, json_file_name)
        pack_doc = {
            "schemaVersion": "2.0",
            "packIndex": sheet_index,
            "packSlug": pack_slug,
            "sheetName": sheet_name,
            "categoryLabel": category_label_first,
            "categoryGroup": category_group,
            "totalItems": len(items),
            "minSourceId": min_id,
            "maxSourceId": max_id,
            "items": items,
        }
        # Step 3: Write normalized pack JSON to disk.
        with open(json_file_path, "w", encoding="utf-8") as fh:
            json.dump(pack_doc, fh, indent=2, ensure_ascii=False)

        total_rows += len(items)
        group_counts[category_group] += len(items)
        pack_summaries.append({
            "packIndex": sheet_index,
            "packSlug": pack_slug,
            "sheetName": sheet_name,
            "fileName": json_file_name,
            "categoryLabel": category_label_first,
            "categoryGroup": category_group,
            "totalItems": len(items),
            "minSourceId": min_id,
            "maxSourceId": max_id,
            "minCatalogId": "mh_" + str(min_id).zfill(5),
            "maxCatalogId": "mh_" + str(max_id).zfill(5),
        })
        print(f"Wrote {json_file_name}: {len(items)} items ({min_id}..{max_id}) [{category_group}]")

    # Step 4: Save canonical Excel copy.
    out_wb.save(out_xlsx_path)
    source_wb.close()

    # Step 5: Write master index JSON.
    master_index = {
        "schemaVersion": "2.0",
        "sourceWorkbook": os.path.basename(source_path),
        "canonicalWorkbook": "misterhorse-catalog-canonical.xlsx",
        "totalPacks": len(pack_summaries),
        "totalItems": total_rows,
        "groupCounts": group_counts,
        "packs": pack_summaries,
        "deferredPacks": [
            {
                "slug": "animated-fonts",
                "url": "https://misterhorse.com/products/animated-fonts/3314",
                "reason": "Deferred pending global font pack strategy"
            },
            {
                "slug": "essential-sound-effects",
                "url": "https://misterhorse.com/products/essential-sound-effects/3263",
                "reason": "Deferred pending global/regional sound library strategy"
            }
        ],
    }
    master_index_path = os.path.join(base_dir, "master-index.json")
    with open(master_index_path, "w", encoding="utf-8") as fh:
        json.dump(master_index, fh, indent=2, ensure_ascii=False)

    print(f"\nDONE: {total_rows} total items across {len(pack_summaries)} packs.")
    print("Group counts:", group_counts)
    print("Canonical Excel:", out_xlsx_path)
    print("Master index:", master_index_path)


if __name__ == "__main__":
    main()
