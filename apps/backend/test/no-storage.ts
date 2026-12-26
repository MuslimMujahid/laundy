/**
 * Nothing listens on this port. Import this before anything else: the app reads
 * the address as soon as its module is loaded.
 */
process.env.BACKEND_S3_ENDPOINT = 'http://127.0.0.1:1';
