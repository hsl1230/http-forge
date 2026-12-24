pm.test('Status code is 201', function () {
  pm.response.to.have.status(201);
});

pm.test('Created order echoes the submitted item', function () {
  const sent = JSON.parse(pm.request.body.raw);
  const created = pm.response.json();
  pm.expect(created.item).to.equal(sent.item);
  pm.expect(created.quantity).to.equal(Number(sent.quantity));
});

// Save the new id so the next request fetches the order we just created.
pm.environment.set('order_id', String(pm.response.json().id));
