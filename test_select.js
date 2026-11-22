const { JSDOM } = require('jsdom');

const dom = new JSDOM(`
<!DOCTYPE html>
<html>
<body>
  <select id="qr-style-select" class="input" onchange="setQRStyle(this.value)">
    <option value="classic">Classic Frame</option>
    <option value="luxurious">Luxurious Gold</option>
  </select>
  <script>
    window.setQRStyle = function(val) {
      console.log('setQRStyle called with:', val);
    };
  </script>
</body>
</html>
`, { runScripts: "dangerously" });

const window = dom.window;
const document = window.document;
const select = document.getElementById('qr-style-select');

// Simulate user selecting "luxurious"
select.value = 'luxurious';
select.dispatchEvent(new window.Event('change'));
