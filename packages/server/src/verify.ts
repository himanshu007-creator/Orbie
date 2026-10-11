import { Clock, Ledger, jsonlStorage } from '@receipts/core';

const file = process.env.RECEIPTS_FILE ?? 'data/ledger.jsonl';
const result = await (await Ledger.open(jsonlStorage(file), new Clock())).verify();
console.log(file, result);
process.exitCode = result.ok ? 0 : 1;
