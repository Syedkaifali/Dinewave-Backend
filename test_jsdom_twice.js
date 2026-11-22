const { JSDOM } = require("jsdom");

const dom = new JSDOM(`<!DOCTYPE html>
<html>
<body>
  <div class="qr-box-card">
    <div id="rs-qr-main"></div>
  </div>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
</body>
</html>`, { runScripts: "dangerously", resources: "usable" });

dom.window.onload = () => {
  const window = dom.window;
  const document = window.document;
  
  window.RESTAURANT = { qr_style: 'classic', qr_color: '#000', qr_logo_url: 'logo.png' };
  const c = document.getElementById('rs-qr-main');
  
  function applyQRBoxStyle() {
    const boxCard = document.querySelector('.qr-box-card');
    if (!boxCard) return;
    const style = window.RESTAURANT?.qr_style || 'classic';
    if (style === 'classic') {
      boxCard.style.background = '';
      boxCard.style.padding = '';
    } else {
      boxCard.style.background = 'transparent';
      boxCard.style.padding = '0';
    }
  }

  function genQR() {
    try {
      c.innerHTML = '';
      
      const wrapper = document.createElement('div');
      wrapper.className = 'qr-frame-wrapper qr-style-' + window.RESTAURANT.qr_style;
      
      const qrInner = document.createElement('div');
      qrInner.id = 'qr-inner-canvas-container';
      wrapper.appendChild(qrInner);
      
      c.appendChild(wrapper);
      
      new window.QRCode(qrInner, { text: 'test', width: 210, height: 210 });
      
      applyQRBoxStyle();
      console.log("HTML length:", document.body.innerHTML.length);
    } catch (e) {
      console.error("Error:", e);
    }
  }
  
  console.log("First call:");
  genQR();
  
  console.log("Second call (luxurious):");
  window.RESTAURANT.qr_style = 'luxurious';
  genQR();
};
