/**
 * DineWaves Performance Utilities
 * Fast, smooth, and accessible helpers
 */

// ============================================
// 1. LAZY LOADING IMAGES
// ============================================
class LazyLoader {
  constructor() {
    this.observer = null;
    this.init();
  }

  init() {
    if ('IntersectionObserver' in window) {
      this.observer = new IntersectionObserver(
        (entries) => {
          entries.forEach(entry => {
            if (entry.isIntersecting) {
              this.loadImage(entry.target);
            }
          });
        },
        {
          rootMargin: '50px 0px',
          threshold: 0.01
        }
      );

      this.observeImages();
    } else {
      // Fallback for older browsers
      this.loadAllImages();
    }
  }

  observeImages() {
    document.querySelectorAll('img[data-src], video[data-src]').forEach(el => {
      this.observer.observe(el);
    });
  }

  loadImage(element) {
    if (element.dataset.src) {
      element.src = element.dataset.src;
      
      if (element.dataset.srcset) {
        element.srcset = element.dataset.srcset;
      }

      element.classList.remove('lazy');
      element.classList.add('loaded');
      
      if (this.observer) {
        this.observer.unobserve(element);
      }
    }
  }

  loadAllImages() {
    document.querySelectorAll('img[data-src], video[data-src]').forEach(el => {
      this.loadImage(el);
    });
  }
}

// ============================================
// 2. LOADING STATES
// ============================================
class LoadingState {
  static show(button, text = 'Loading...') {
    if (!button) return;
    
    button.disabled = true;
    button.dataset.originalText = button.innerHTML;
    button.innerHTML = `
      <svg class="animate-spin inline-block w-4 h-4 mr-2" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
      </svg>
      ${text}
    `;
  }

  static hide(button) {
    if (!button) return;
    
    button.disabled = false;
    if (button.dataset.originalText) {
      button.innerHTML = button.dataset.originalText;
      delete button.dataset.originalText;
    }
  }

  static success(button, text = 'Success!', duration = 2000) {
    if (!button) return;
    
    const original = button.innerHTML;
    button.innerHTML = `
      <svg class="inline-block w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
      </svg>
      ${text}
    `;
    
    setTimeout(() => {
      button.innerHTML = original;
      button.disabled = false;
    }, duration);
  }

  static error(button, text = 'Error', duration = 2000) {
    if (!button) return;
    
    const original = button.innerHTML;
    button.innerHTML = `
      <svg class="inline-block w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
      </svg>
      ${text}
    `;
    
    setTimeout(() => {
      button.innerHTML = original;
      button.disabled = false;
    }, duration);
  }
}

// ============================================
// 3. FORM VALIDATION
// ============================================
class FormValidator {
  static rules = {
    email: {
      pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      message: 'Please enter a valid email address'
    },
    phone: {
      pattern: /^[\d\s\+\-\(\)]{10,}$/,
      message: 'Please enter a valid phone number'
    },
    required: {
      pattern: /.+/,
      message: 'This field is required'
    },
    minLength: (length) => ({
      pattern: new RegExp(`.{${length},}`),
      message: `Minimum ${length} characters required`
    }),
    maxLength: (length) => ({
      pattern: new RegExp(`^.{0,${length}}$`),
      message: `Maximum ${length} characters allowed`
    })
  };

  static validate(input, rules = []) {
    this.clearError(input);
    
    for (const rule of rules) {
      const validation = typeof rule === 'function' ? rule : this.rules[rule];
      
      if (!validation) continue;
      
      if (!validation.pattern.test(input.value.trim())) {
        this.showError(input, validation.message);
        return false;
      }
    }
    
    return true;
  }

  static showError(input, message) {
    input.classList.add('border-red-500', 'focus:border-red-500');
    input.setAttribute('aria-invalid', 'true');
    
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message text-red-500 text-sm mt-1 animate-fade-in';
    errorDiv.textContent = message;
    errorDiv.setAttribute('role', 'alert');
    
    input.parentNode.appendChild(errorDiv);
  }

  static clearError(input) {
    input.classList.remove('border-red-500', 'focus:border-red-500');
    input.removeAttribute('aria-invalid');
    
    const error = input.parentNode.querySelector('.error-message');
    if (error) {
      error.remove();
    }
  }

  static clearAllErrors(form) {
    form.querySelectorAll('.error-message').forEach(el => el.remove());
    form.querySelectorAll('[aria-invalid]').forEach(el => {
      el.classList.remove('border-red-500', 'focus:border-red-500');
      el.removeAttribute('aria-invalid');
    });
  }
}

// ============================================
// 4. DEBOUNCE & THROTTLE
// ============================================
function debounce(func, wait = 300) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

function throttle(func, limit = 100) {
  let inThrottle;
  return function(...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}

// ============================================
// 5. SMOOTH SCROLL
// ============================================
function smoothScrollTo(target, duration = 800) {
  const element = typeof target === 'string' ? document.querySelector(target) : target;
  if (!element) return;

  const targetPosition = element.getBoundingClientRect().top + window.pageYOffset;
  const startPosition = window.pageYOffset;
  const distance = targetPosition - startPosition;
  let startTime = null;

  function animation(currentTime) {
    if (startTime === null) startTime = currentTime;
    const timeElapsed = currentTime - startTime;
    const run = ease(timeElapsed, startPosition, distance, duration);
    window.scrollTo(0, run);
    if (timeElapsed < duration) requestAnimationFrame(animation);
  }

  function ease(t, b, c, d) {
    t /= d / 2;
    if (t < 1) return c / 2 * t * t + b;
    t--;
    return -c / 2 * (t * (t - 2) - 1) + b;
  }

  requestAnimationFrame(animation);
}

// ============================================
// 6. TOAST NOTIFICATIONS
// ============================================
class Toast {
  static container = null;

  static init() {
    if (!this.container) {
      this.container = document.createElement('div');
      this.container.id = 'toast-container';
      this.container.className = 'fixed bottom-4 right-4 z-50 flex flex-col gap-2';
      document.body.appendChild(this.container);
    }
  }

  static show(message, type = 'info', duration = 3000) {
    this.init();

    const toast = document.createElement('div');
    toast.className = `toast-item px-4 py-3 rounded-lg shadow-lg text-white transform transition-all duration-300 translate-x-full opacity-0 ${this.getTypeClass(type)}`;
    toast.setAttribute('role', 'alert');
    toast.innerHTML = `
      <div class="flex items-center gap-2">
        ${this.getIcon(type)}
        <span>${message}</span>
      </div>
    `;

    this.container.appendChild(toast);

    // Trigger animation
    requestAnimationFrame(() => {
      toast.classList.remove('translate-x-full', 'opacity-0');
    });

    // Auto remove
    setTimeout(() => {
      toast.classList.add('translate-x-full', 'opacity-0');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  static getTypeClass(type) {
    const classes = {
      success: 'bg-green-500',
      error: 'bg-red-500',
      warning: 'bg-yellow-500',
      info: 'bg-blue-500'
    };
    return classes[type] || classes.info;
  }

  static getIcon(type) {
    const icons = {
      success: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>',
      error: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>',
      warning: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>',
      info: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>'
    };
    return icons[type] || icons.info;
  }
}

// ============================================
// 7. SKELETON LOADER
// ============================================
class SkeletonLoader {
  static create(type = 'card', count = 1) {
    const templates = {
      card: `
        <div class="skeleton-card animate-pulse bg-white p-6 rounded-lg border">
          <div class="h-4 bg-gray-200 rounded w-3/4 mb-4"></div>
          <div class="h-4 bg-gray-200 rounded w-1/2 mb-4"></div>
          <div class="h-4 bg-gray-200 rounded w-full"></div>
        </div>
      `,
      list: `
        <div class="skeleton-list-item animate-pulse flex items-center gap-4 p-4 border-b">
          <div class="w-12 h-12 bg-gray-200 rounded-full"></div>
          <div class="flex-1">
            <div class="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
            <div class="h-3 bg-gray-200 rounded w-1/2"></div>
          </div>
        </div>
      `,
      table: `
        <tr class="skeleton-table-row animate-pulse">
          <td class="p-4"><div class="h-4 bg-gray-200 rounded w-full"></div></td>
          <td class="p-4"><div class="h-4 bg-gray-200 rounded w-full"></div></td>
          <td class="p-4"><div class="h-4 bg-gray-200 rounded w-full"></div></td>
        </tr>
      `
    };

    const template = templates[type] || templates.card;
    return template.repeat(count);
  }

  static show(container, type = 'card', count = 3) {
    if (typeof container === 'string') {
      container = document.querySelector(container);
    }
    if (!container) return;

    container.innerHTML = this.create(type, count);
  }

  static hide(container) {
    if (typeof container === 'string') {
      container = document.querySelector(container);
    }
    if (!container) return;

    container.innerHTML = '';
  }
}

// ============================================
// 8. PERFORMANCE MONITORING
// ============================================
class PerformanceMonitor {
  static init() {
    if ('PerformanceObserver' in window) {
      // Monitor LCP
      const lcpObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const lastEntry = entries[entries.length - 1];
        console.log('LCP:', lastEntry.renderTime || lastEntry.loadTime);
      });
      lcpObserver.observe({ entryTypes: ['largest-contentful-paint'] });

      // Monitor FID
      const fidObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        entries.forEach(entry => {
          console.log('FID:', entry.processingStart - entry.startTime);
        });
      });
      fidObserver.observe({ entryTypes: ['first-input'] });

      // Monitor CLS
      let clsScore = 0;
      const clsObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) {
            clsScore += entry.value;
            console.log('CLS:', clsScore);
          }
        }
      });
      clsObserver.observe({ entryTypes: ['layout-shift'] });
    }
  }

  static logPageLoad() {
    window.addEventListener('load', () => {
      const perfData = performance.getEntriesByType('navigation')[0];
      console.log('Page Load Metrics:', {
        DNS: perfData.domainLookupEnd - perfData.domainLookupStart,
        TCP: perfData.connectEnd - perfData.connectStart,
        Request: perfData.responseStart - perfData.requestStart,
        Response: perfData.responseEnd - perfData.responseStart,
        DOM: perfData.domContentLoadedEventEnd - perfData.domContentLoadedEventStart,
        Load: perfData.loadEventEnd - perfData.loadEventStart,
        Total: perfData.loadEventEnd - perfData.fetchStart
      });
    });
  }
}

// ============================================
// 9. ACCESSIBILITY HELPERS
// ============================================
class A11y {
  static trapFocus(element) {
    const focusableElements = element.querySelectorAll(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    
    const firstFocusable = focusableElements[0];
    const lastFocusable = focusableElements[focusableElements.length - 1];

    element.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        if (e.shiftKey && document.activeElement === firstFocusable) {
          e.preventDefault();
          lastFocusable.focus();
        } else if (!e.shiftKey && document.activeElement === lastFocusable) {
          e.preventDefault();
          firstFocusable.focus();
        }
      }
    });

    firstFocusable?.focus();
  }

  static announceToScreenReader(message, priority = 'polite') {
    const announcement = document.createElement('div');
    announcement.setAttribute('role', 'status');
    announcement.setAttribute('aria-live', priority);
    announcement.className = 'sr-only';
    announcement.textContent = message;
    
    document.body.appendChild(announcement);
    setTimeout(() => announcement.remove(), 1000);
  }
}

// ============================================
// 10. INITIALIZE ON DOM READY
// ============================================
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

function init() {
  // Initialize lazy loading
  new LazyLoader();
  
  // Initialize performance monitoring (dev only)
  if (window.location.hostname === 'localhost') {
    PerformanceMonitor.init();
    PerformanceMonitor.logPageLoad();
  }
  
  // Add smooth scroll to all anchor links
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
      e.preventDefault();
      const target = document.querySelector(this.getAttribute('href'));
      if (target) {
        smoothScrollTo(target);
      }
    });
  });
}

// Export for use in other scripts
window.DineWaves = {
  LazyLoader,
  LoadingState,
  FormValidator,
  Toast,
  SkeletonLoader,
  PerformanceMonitor,
  A11y,
  debounce,
  throttle,
  smoothScrollTo
};
