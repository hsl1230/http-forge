pm.test('Status code is 200', function () {
  pm.response.to.have.status(200);
});

pm.test('Fetches the order referenced by order_id', function () {
  const order = pm.response.json();
  pm.expect(String(order.id)).to.equal(pm.environment.get('order_id'));
});
