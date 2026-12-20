// Makes a Mongoose model append-only: documents can be created, never updated or deleted
// through the app. Used for decisions and audit events.
// (Someone with direct database access could still edit them. That's what the hash chain detects.)

const BLOCKED = [
  'updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace',
  'deleteOne', 'deleteMany', 'findOneAndDelete',
];

export function appendOnly(schema, name) {
  for (const op of BLOCKED) {
    schema.pre(op, function block() {
      throw new Error(`${name} records are append-only (${op} is not allowed)`);
    });
  }
  schema.pre('save', function onlyNew() {
    if (!this.isNew) throw new Error(`${name} records are append-only (edits are not allowed)`);
  });
}
