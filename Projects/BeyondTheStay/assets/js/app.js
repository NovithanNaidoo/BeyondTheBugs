/* ==========================================================================
   BEYONDTHESTAY
   ==========================================================================
   Progressive enhancement only. Every page works with this file blocked -
   the forms submit, the nav links navigate, the content is readable. What
   is here makes those things nicer, never possible.

   Loaded with `defer`, so the DOM is parsed before any of it runs and
   there is no DOMContentLoaded wrapper.
   ========================================================================== */

(function () {
  'use strict';

  var $  = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  function formatZar(amount) {
    return 'R ' + Number(amount).toLocaleString('en-ZA', { maximumFractionDigits: 0 })
                                .replace(/,/g, ' ');
  }

  /* ======================================================================
     Sticky header

     Transparent over the dark hero, solid once scrolled past it. Inner
     pages are solid from the start - they have no hero to sit over, and a
     transparent header there is white text on near-white.
     ====================================================================== */

  var header = $('#siteHeader');
  if (header && !document.body.classList.contains('page--inner')) {
    var onScroll = function () {
      header.classList.toggle('is-solid', window.scrollY > 80);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ======================================================================
     Mobile navigation
     ====================================================================== */

  var menuToggle = $('#menuToggle');
  var mobileNav  = $('#mobileNav');

  if (menuToggle && mobileNav) {
    var setNav = function (open) {
      mobileNav.hidden = !open;
      menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    };

    menuToggle.addEventListener('click', function () {
      setNav(mobileNav.hidden);
    });

    // Escape closes it. Anyone navigating by keyboard expects this, and
    // without it the only way out is to find the button again.
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !mobileNav.hidden) {
        setNav(false);
        menuToggle.focus();
      }
    });
  }

  /* ======================================================================
     Scroll reveals

     The CSS handles prefers-reduced-motion, so there is no media query
     here. Without IntersectionObserver everything is simply shown - the
     content must never depend on an animation having run.
     ====================================================================== */

  var reveals = $$('.reveal');
  if (reveals.length) {
    if (!('IntersectionObserver' in window)) {
      reveals.forEach(function (el) { el.classList.add('is-shown'); });
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-shown');
            io.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -12% 0px', threshold: 0.05 });

      reveals.forEach(function (el) { io.observe(el); });
    }
  }

  /* ======================================================================
     Budget sliders

     <input type="range" data-money-out="someElementId"> keeps that
     element's text in step with the value.
     ====================================================================== */

  $$('[data-money-out]').forEach(function (input) {
    var out = $('#' + input.getAttribute('data-money-out'));
    if (!out) { return; }

    var sync = function () { out.textContent = formatZar(Number(input.value)); };
    sync();
    input.addEventListener('input', sync);
  });

  /* ======================================================================
     Registration: the student number field

     Only students have one. Hiding it is not enough - a hidden input that
     is still `required` blocks submission with a validation message the
     user cannot see or reach, which looks like a broken button.
     ====================================================================== */

  var roleInputs = $$('input[name="role"]');
  var studentOnly = $('.student-only');

  if (roleInputs.length && studentOnly) {
    var syncRole = function () {
      var selected = $('input[name="role"]:checked');
      var isStudent = selected && selected.value === 'student';

      studentOnly.hidden = !isStudent;

      var field = studentOnly.querySelector('input');
      if (field) { field.required = Boolean(isStudent); }
    };

    roleInputs.forEach(function (input) {
      input.addEventListener('change', syncRole);
    });
    syncRole();
  }
}());
