const { ObjectId } = require('mongodb');

/** Safely convert a string to ObjectId. Returns null if invalid. */
function toId(str) {
  try {
    return new ObjectId(str);
  } catch {
    return null;
  }
}

module.exports = { ObjectId, toId };
