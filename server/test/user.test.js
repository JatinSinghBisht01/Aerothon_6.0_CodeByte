const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

require('../src/models/User');
const User = mongoose.model('User');

test('saving users hashes new and changed passwords without rehashing unchanged passwords', async (t) => {
    // Stub only database writes: real Mongoose save middleware and bcrypt still run.
    const writes = [];
    const insertOne = User.collection.insertOne;
    const updateOne = User.collection.updateOne;
    t.after(() => {
        User.collection.insertOne = insertOne;
        User.collection.updateOne = updateOne;
    });
    User.collection.insertOne = async (document) => {
        writes.push(document.password);
        return { acknowledged: true, insertedId: document._id };
    };
    User.collection.updateOne = async (_filter, update) => {
        if (update.$set?.password) writes.push(update.$set.password);
        return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
    };

    const user = new User({ email: 'user@example.test', password: 'initial-password' });
    await user.save();
    const originalHash = user.password;
    assert.notEqual(originalHash, 'initial-password');
    assert.equal(await bcrypt.compare('initial-password', originalHash), true);
    assert.equal(await user.comparePassword('initial-password'), true);
    assert.equal(writes[0], originalHash);

    user.email = 'updated@example.test';
    await user.save();
    assert.equal(user.password, originalHash);
    assert.equal(writes.length, 1);

    user.password = 'replacement-password';
    await user.save();
    assert.notEqual(user.password, originalHash);
    assert.equal(await bcrypt.compare('replacement-password', user.password), true);
    assert.equal(await bcrypt.compare('initial-password', user.password), false);
    assert.equal(writes[1], user.password);
});
