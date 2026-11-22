/**
 * Runs before app.js: server redirect ?payment=required, INR display helpers, Razorpay options (amount from order only).
 */
(function () {
  'use strict';

  function stripPaymentRedirectQuery() {
    try {
      var u = new URL(window.location.href);
      if (u.searchParams.get('payment') === 'required') {
        try {
          sessionStorage.setItem('dw-portal-payment', '1');
        } catch (_) {}
        u.searchParams.delete('payment');
        var next = u.pathname + (u.search || '') + (u.hash || '');
        window.history.replaceState({}, '', next);
      }
    } catch (_) {}
  }

  stripPaymentRedirectQuery();

  function paiseToInrDisplay(paise) {
    var n = Number(paise);
    if (!Number.isFinite(n)) return '';
    var rupees = n / 100;
    var hasFraction = Math.abs(rupees % 1) > 1e-6;
    return '₹' + rupees.toLocaleString('en-IN', {
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: 2
    });
  }

  /**
   * Razorpay: with order_id the amount is taken from the order (paise). Do not pass a duplicate amount.
   */
  function buildRazorpayOptions(orderData, extra) {
    var o = Object.assign({}, extra);
    o.key = orderData.keyId;
    o.currency = (orderData.currency || 'INR').toUpperCase();
    if (orderData.orderId) {
      o.order_id = orderData.orderId;
    } else if (orderData.amount != null) {
      o.amount = Number(orderData.amount);
    }
    return o;
  }

  window.dwPortalPayment = {
    hadServerPaymentRedirect: function () {
      try {
        return sessionStorage.getItem('dw-portal-payment') === '1';
      } catch (_) {
        return false;
      }
    },
    consumeServerPaymentRedirect: function () {
      try {
        sessionStorage.removeItem('dw-portal-payment');
      } catch (_) {}
    },
    paiseToInrDisplay: paiseToInrDisplay,
    buildRazorpayOptions: buildRazorpayOptions,
    formatOrderTotalLabel: function (orderData) {
      if (!orderData) return '';
      if (orderData.amountDisplayInr != null && orderData.amountDisplayInr !== '') {
        return '₹' + String(orderData.amountDisplayInr);
      }
      return paiseToInrDisplay(orderData.amount);
    }
  };
})();
