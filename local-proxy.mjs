export default {
  '/api/local': {
    target: 'http://127.0.0.1:5050',
    rewrite: path => path.replace(/^\/api\/local(?=\/|$)/, ''),
  },
  '/api/ai': { target: 'http://127.0.0.1:5050' },
  '/api/analyzer': { target: 'http://127.0.0.1:5050' },
  '/api/spam': {
    target: 'http://127.0.0.1:8000',
    rewrite: path => path.replace(/^\/api\/spam(?=\/|$)/, ''),
  },
}
