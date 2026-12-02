(() => {
  'use strict';
  const scene = document.querySelector('[data-nfc-demo]');
  if (!scene) return;
  const button = scene.querySelector('[data-nfc-toggle]');
  const art = scene.querySelector('.nfc-demo-art');
  const journey = art?.querySelector('.nfc-demo-phone');
  const phone = art?.querySelector('.nfc-demo-phone-entrance');
  const steps = [...scene.querySelectorAll('.nfc-demo-steps li')];
  if (!button || !art) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 650px)');
  const canObserve = 'IntersectionObserver' in window;
  let paused = false;
  let completed = false;
  let visible = !canObserve;
  let introduced = !canObserve || !phone || typeof phone.animate !== 'function' || motion.matches;
  let entrance = null;
  let stepFrame = null;
  let currentStep = -1;
  // Phone reaches the card, the notification is shown, and the menu starts opening.
  const stepStarts = [0.27, 0.36, 0.60];
  scene.classList.toggle('is-intro-pending', !introduced);

  function showStep(progress) {
    const next = stepStarts.findIndex(start => progress < start);
    const step = (next < 0 ? stepStarts.length : next) - 1;
    if (step === currentStep) return;
    steps[currentStep]?.removeAttribute('aria-current');
    steps[step]?.setAttribute('aria-current', 'step');
    steps.forEach((item, index) => item.classList.toggle('is-complete', index < step));
    currentStep = step;
  }

  function stopStepTracking() {
    if (stepFrame !== null) cancelAnimationFrame(stepFrame);
    stepFrame = null;
  }

  function trackSteps(playing) {
    stopStepTracking();
    if (completed) {
      showStep(1);
      return;
    }
    // Use the phone animation's own clock so the steps pause and replay with the scene.
    const animation = journey?.getAnimations?.().find(item => item.animationName === 'nfc-phone-journey');
    const duration = animation?.effect?.getComputedTiming().duration;
    if (!duration) {
      showStep(0);
      return;
    }
    function syncStep() {
      stepFrame = null;
      showStep(animation.currentTime / duration);
      if (playing && animation.playState === 'running') stepFrame = requestAnimationFrame(syncStep);
    }
    syncStep();
  }

  function finishEntrance() {
    if (entrance) {
      entrance.onfinish = null;
      entrance.cancel();
      entrance = null;
    }
    introduced = true;
    scene.classList.remove('is-intro-pending');
  }
  function update() {
    if (motion.matches) {
      paused = true;
      completed = true;
    }
    const stopped = paused || !visible || document.hidden;
    if (motion.matches && !introduced) finishEntrance();
    if (!introduced && !entrance && !stopped) {
      entrance = phone.animate([
        { transform: 'translateY(610px)', opacity: 0, offset: 0 },
        { opacity: 1, offset: .25 },
        { transform: 'translateY(0)', opacity: 1, offset: 1 }
      ], { duration: 1100, easing: 'cubic-bezier(.22, .75, .25, 1)', fill: 'both' });
      entrance.onfinish = () => { finishEntrance(); update(); };
    }
    scene.classList.toggle('is-paused', stopped || motion.matches || !introduced);
    if (entrance) stopped ? entrance.pause() : entrance.play();
    trackSteps(!stopped && introduced);
    button.textContent = paused || completed ? 'Play animation' : 'Pause animation';
    button.setAttribute('aria-pressed', String(paused));
    button.hidden = motion.matches;
  }
  function size() { art.setAttribute('viewBox', compact.matches ? '220 0 650 610' : '0 0 1100 610'); }
  button.addEventListener('click', () => {
    if (completed) {
      // Reset the finished CSS timelines only on an explicit replay.
      scene.classList.add('is-restarting');
      void art.getBoundingClientRect();
      scene.classList.remove('is-restarting');
      completed = false;
      paused = false;
    } else {
      paused = !paused;
    }
    update();
  });
  art.addEventListener('animationend', event => {
    if (event.target !== journey || event.animationName !== 'nfc-phone-journey') return;
    completed = true;
    paused = true;
    update();
  });
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pageshow', update);
  window.addEventListener('pagehide', () => {
    entrance?.pause();
    stopStepTracking();
  });
  motion.addEventListener('change', update);
  compact.addEventListener('change', size);
  if (canObserve) {
    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= .12);
      update();
    }, { threshold: .12, rootMargin: '0px 0px -40px 0px' });
    observer.observe(art);
  }
  size();
  update();
})();
