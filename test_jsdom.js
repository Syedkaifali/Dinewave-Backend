const { JSDOM } = require("jsdom");
const fs = require("fs");

const dom = new JSDOM(`<!DOCTYPE html>
<html>
<body>
  <div class="qr-box-card">
    <div id="rs-qr-main"></div>
    <h4 id="rs-qr-name">My Restaurant</h4>
    <p>Scan to view menu</p>
  </div>
  
  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
</body>
</html>`, { runScripts: "dangerously", resources: "usable" });

dom.window.onload = () => {
  const window = dom.window;
  const document = window.document;
  
  window.RESTAURANT = { qr_style: 'luxurious', qr_color: '#000', qr_logo_url: 'logo.png' };
  const c = document.getElementById('rs-qr-main');
  
  function applyQRBoxStyle() {
    const boxCard = document.querySelector('.qr-box-card');
    if (!boxCard) return;
    const style = window.RESTAURANT?.qr_style || 'classic';
    if (style === 'classic') {
      boxCard.style.background = '';
      boxCard.style.border = '';
      boxCard.style.borderRadius = '';
      boxCard.style.boxShadow = '';
      boxCard.style.padding = '';
    } else {
      boxCard.style.background = 'transparent';
      boxCard.style.border = 'none';
      boxCard.style.borderRadius = '0';
      boxCard.style.boxShadow = 'none';
      boxCard.style.padding = '0';
    }
  }

  function genQR() {
    try {
      c.innerHTML = '';
      const color = '#000';
      const s = 180;
      
      const wrapper = document.createElement('div');
      wrapper.className = 'qr-frame-wrapper qr-style-' + window.RESTAURANT.qr_style;
      wrapper.style.position = 'relative';
      wrapper.style.display = 'inline-block';
      wrapper.style.lineHeight = '0';
      
      const qrInner = document.createElement('div');
      qrInner.id = 'qr-inner-canvas-container';
      wrapper.appendChild(qrInner);
      
      c.appendChild(wrapper);
      
      new window.QRCode(qrInner, {
        text: 'test',
        width: s,
        height: s,
        colorDark: color,
        colorLight: '#FFFFFF',
        correctLevel: window.QRCode.CorrectLevel.H
      });
      
      const img = new window.Image();
      img.className = 'qr-center-logo';
      img.src = 'logo.png';
      wrapper.appendChild(img);
      
      applyQRBoxStyle();
      
      console.log("HTML:", document.body.innerHTML);
    } catch (e) {
      console.error("Error:", e);
    }
  }
  
  genQR();
};
