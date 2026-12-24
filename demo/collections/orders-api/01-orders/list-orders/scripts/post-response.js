pm.test('Status code is 200', function () {
  pm.response.to.have.status(200);
});

pm.test('Returns a non-empty list of orders', function () {
  const orders = pm.response.json();
  pm.expect(orders).to.be.an('array');
  pm.expect(orders.length).to.be.above(0);
  pm.expect(orders[0].id).to.be.a('number');
  pm.expect(orders[0].item).to.be.a('string');
  pm.expect(orders[0].status).to.be.a('string');
});

// Chain the first order into the next request in the suite.
pm.environment.set('order_id', String(pm.response.json()[0].id));
