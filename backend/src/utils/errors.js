/** Error carrying an HTTP status so the central handler can use it. */
export function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}
