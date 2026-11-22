const http = require('https');

const data = JSON.stringify({
  "host": "www.dinewaves.com",
  "key": "c1a2df3f59b54b70a1efde36ab40ab90",
  "keyLocation": "https://www.dinewaves.com/c1a2df3f59b54b70a1efde36ab40ab90.txt",
  "urlList": [
      "https://www.dinewaves.com/",
      "https://www.dinewaves.com/pricing.html",
      "https://www.dinewaves.com/features.html",
      "https://www.dinewaves.com/blog/"
  ]
});

const options = {
  hostname: 'api.indexnow.org',
  path: '/indexnow',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': data.length
  }
};

const req = http.request(options, (res) => {
  console.log(`STATUS: ${res.statusCode}`);
  res.on('data', (d) => {
    process.stdout.write(d);
  });
});

req.on('error', (error) => {
  console.error(error);
});

req.write(data);
req.end();
