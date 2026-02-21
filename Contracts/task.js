'use strict';

// Create Iterator for given dataset with Symbol.asyncIterator
// Use for..of to iterate it and pass data to Basket
// Basket is limited to certain amount
// After iteration ended Basket should return Thenable
// to notify us with final list of items, total and
// escalated errors

class PurchaseIterator {
  static create(dataset) {
    return {
      [Symbol.asyncIterator]() {
        let index = 0;
        return {
          async next() {
            if (index >= dataset.length) {
              return { value: null, done: true };
            }
            const value = dataset[index];
            index += 1;
            return { value, done: false };
          },
        };
      },
    };
  }
}

class Basket {
  #limit;
  #onComplete;
  #items;
  #total;
  #errors;
  #thenCallbacks;
  #resolved;
  #result;

  constructor({ limit }, onComplete) {
    this.#limit = limit;
    this.#onComplete = onComplete;
    this.#items = [];
    this.#total = 0;
    this.#errors = [];
    this.#thenCallbacks = [];
    this.#resolved = false;
    this.#result = null;
  }

  add(item) {
    if (this.#resolved) return;
    const newTotal = this.#total + (item.price ?? 0);
    if (newTotal <= this.#limit) {
      this.#items.push(item);
      this.#total = newTotal;
    } else {
      this.#errors.push(item);
    }
  }

  end() {
    if (this.#resolved) return;
    this.#resolved = true;
    this.#result = {
      items: [...this.#items],
      total: this.#total,
      errors: [...this.#errors],
    };
    this.#onComplete(this.#result.items, this.#result.total, this.#result.errors);
    const pendingCallbacks = this.#thenCallbacks;
    this.#thenCallbacks = [];
    const result = this.#result;
    queueMicrotask(() => {
      for (const { onFulfilled, onRejected } of pendingCallbacks) {
        this.#runThenCallback(onFulfilled, onRejected, result);
      }
    });
  }

  #runThenCallback(onFulfilled, onRejected, result) {
    const fulfillFn = onFulfilled !== undefined && onFulfilled !== null ? onFulfilled : (value) => value;
    try {
      fulfillFn(result);
    } catch (error) {
      if (onRejected) onRejected(error);
    }
  }

  then(onFulfilled, onRejected) {
    if (this.#resolved) {
      queueMicrotask(() => {
        this.#runThenCallback(onFulfilled, onRejected, this.#result);
      });
      return this;
    }
    this.#thenCallbacks.push({ onFulfilled, onRejected });
    return this;
  }
}

const purchase = [
  { name: 'Laptop',  price: 1500 },
  { name: 'Mouse',  price: 25 },
  { name: 'Keyboard',  price: 100 },
  { name: 'HDMI cable',  price: 10 },
  { name: 'Bag', price: 50 },
  { name: 'Mouse pad', price: 5 },
];

const main = async () => {
  const goods = PurchaseIterator.create(purchase);
  const basket = new Basket({ limit: 1050 }, (items, total, errors) => {
    console.log('Total:', total);
    console.log('Items in basket:', items.length);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      console.log(`${i + 1}. ${item.name} - price: ${item.price}`);
    }
    if (errors.length) {
      console.log('Escalated (over limit):', errors.length);
      for (let i = 0; i < errors.length; i++) {
        const error = errors[i];
        console.log(`${i + 1}. ${error.name} - price: ${error.price}`);
      }
    }
  });

  basket.then(({ items, total, errors }) => {
    console.log('First then — items:', items.length, 'total:', total, 'errors:', errors.length);
  });
  basket.then(() => console.log('Second then'));
  basket.then(() => console.log('Third then'));
  // Hint: call async function without await
  for await (const item of goods) {
    basket.add(item);
  }
  // Hint: Add backet.end();
  basket.end();
};

main();
