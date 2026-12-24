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

// A payer-filtered search can return a hold with no payer ID.
const hold = {...payment, payer: {}, payment_type_id:'account_money',
  operation_type:'regular_payment', status:'authorized', status_detail:'pending_capture',
  transaction_details:{total_paid_amount:110.20}};
let rows = [hold,hold];
ctx.mpGet = (_, path) => {
  if (path === '/users/me') return {id:1};
  assert.match(path, /search[?]payer.id=1&/);
  if (!rows) throw Error('offline');
  return {results:rows};
};
ctx.pagosDeMails = () => ({pagos:[], vistos:[]});
data = {};
ctx.leerPagos();
ctx.leerPagos();
assert.equal(data.autorizaciones.length, 1);
assert.equal(data.autorizaciones[0].monto,110.20);
assert.equal(data.pagos.length,0);
const view = {buzon:data,esc:String,$:n=>n.toFixed(2)};
vm.runInNewContext(html.slice(html.indexOf('function autorizacionesMP('),html.indexOf('function renderEsteMes(')),view);
assert.match(view.autorizacionesMP(data.autorizaciones[0].fecha.slice(0,7)), /Servicio online.*110.20/);
rows = null;
ctx.leerPagos();
assert.equal(data.autorizaciones.length,1);
rows = [{...hold,status:'cancelled'}];
ctx.leerPagos();
assert.equal(data.autorizaciones.length + data.pagos.length,0);
rows = [hold];
ctx.leerPagos();
rows = [{...hold,status:'approved',status_detail:'accredited'}];
ctx.leerPagos();
ctx.leerPagos();
assert.equal(data.autorizaciones.length,0);
assert.equal(data.pagos.length,1);
assert.equal(data.pagos[0].monto,110.20);
