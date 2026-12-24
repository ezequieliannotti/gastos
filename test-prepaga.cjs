const assert = require('node:assert/strict');
const vm = require('node:vm');
const html = require('node:fs').readFileSync(__dirname + '/index.html', 'utf8');
const lector = html.split('id="lectorGs">')[1].split('</script>')[0];
let data = { pagos: [], mails: ['correo'] }, writes = 0;
const file = {
  getBlob: () => ({getDataAsString: () => JSON.stringify(data)}),
  setContent: s => { data = JSON.parse(s); writes++; }
};
const ctx = {
  PropertiesService: {getScriptProperties: () => ({getProperty: key => key === 'MP_TOKEN' ? 'test' : '123'})},
  LockService: {getScriptLock: () => ({tryLock: () => true, releaseLock() {}})},
  DriveApp: {getFileById: () => file}
};
vm.runInNewContext(lector, ctx);
const payment = {id:123, payer:{id:1}, collector_id:2, status:'approved', payment_type_id:'prepaid_card',
  transaction_amount:100.25, date_created:new Date().toISOString(), description:'Servicio online'};
let result;
ctx.mpGet = (_, path) => {
  if (path === '/users/me') return {id:1};
  assert.equal(path, '/v1/payments/123');
  return result;
};
for (const patch of [{payer:{id:3}}, {collector_id:1}, {id:456}, {status:'pending'},
  {payment_type_id:'credit_card'}, {transaction_amount_refunded:100.25}]) {
  result = {...payment, ...patch};
  assert.throws(() => ctx.recuperarPrepaga(), /verificar|vigente/);
}
assert.equal(writes, 0);
result = payment;
ctx.recuperarPrepaga();
ctx.recuperarPrepaga();
assert.equal(writes, 1);
assert.deepEqual(data.mails, ['correo']);
const [p] = data.pagos;
assert.deepEqual([p.id,p.medio,p.prepaga,p.monto], ['mp-123','cuenta',true,100.25]);
p.id = 'mp-456';
assert.throws(() => ctx.recuperarPrepaga(), /duplicado/);
assert.equal(writes, 1);
