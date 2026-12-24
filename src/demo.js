import { processDocument } from './pipeline.js';
import { createStore, syntheticFile, approvedAudit, mockErp } from './mocks.js';

const store = createStore();
const erp = mockErp();
const auditor = async () => approvedAudit();
for (const requestRef of ['DEMO-REQ-001', 'DEMO-REQ-002']) {
  const result = await processDocument(
    { requestRef, file: syntheticFile(), register: true },
    { store, auditor, erp },
  );
  console.log(JSON.stringify({ ...result, erpCalls: erp.calls }));
}
