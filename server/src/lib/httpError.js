// An Error that carries an HTTP status and a machine-readable code.
// Thrown from services; turned into a JSON response by the central error handler in app.js.
export class HttpError extends Error {
  constructor(status, message, code = undefined) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (msg, code) => new HttpError(400, msg, code);
export const forbidden = (msg, code) => new HttpError(403, msg, code);
export const notFound = (msg = 'Not found') => new HttpError(404, msg, 'NOT_FOUND');
export const conflict = (msg, code) => new HttpError(409, msg, code);
