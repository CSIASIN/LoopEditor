#!/usr/bin/env node
// File: bin/vforge.js
// The only job of this file: start cli_1() and set the exit code.
import { cli_1 } from '../src/cli_1.js';

const exitCode = await cli_1(process.argv.slice(2));
// Setting the code (instead of calling process.exit) lets piped output finish writing.
process.exitCode = exitCode;
