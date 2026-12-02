(() => {
  'use strict';
  window.createDesignerMotion = (idle, flipper, options = {}) => {
    const media = options.motion || matchMedia('(prefers-reduced-motion: reduce)');
    const flat = 'rotateX(0deg) rotateY(0deg)';
    const holds = new Set();
    let loop = null, settle = null, turn = null, rest = null;
    let held = false, targetBack = false, angle = 0, turnFrom = 0, turnTo = 0;
    const canAnimate = () => !media.matches && typeof idle.animate === 'function';
    const cancelSettle = () => {
      if (settle) { settle.onfinish = null; settle.cancel(); settle = null; }
    };
    function startLoop() {
      if (loop || !canAnimate()) return;
      loop = idle.animate([
        { transform: 'rotateX(3.5deg) rotateY(-10.5deg)', offset: 0, easing: 'ease-in-out' },
        { transform: 'rotateX(-6deg) rotateY(4.5deg)', offset: .33, easing: 'ease-in-out' },
        { transform: 'rotateX(5.5deg) rotateY(10.5deg)', offset: .66, easing: 'ease-in-out' },
        { transform: 'rotateX(3.5deg) rotateY(-10.5deg)', offset: 1 }
      ], { duration: 7500, iterations: Infinity, fill: 'both' });
      loop.currentTime = 0;
    }
    function reconcile() {
      const next = holds.size > 0;
      options.onHold?.(next);
      if (next === held) return;
      held = next;
      if (!canAnimate()) { idle.style.transform = flat; return; }
      startLoop();
      // Read the visible pose before cancelling an interrupted ease.
      const from = getComputedStyle(idle).transform;
      cancelSettle();
      if (next) {
        const time = loop.currentTime ?? 0;
        loop.pause();
        loop.currentTime = time;
        if (rest === null) rest = getComputedStyle(idle).transform;
      }
      const animation = idle.animate([
        { transform: from }, { transform: next ? flat : rest || flat }
      ], { duration: 700, easing: 'cubic-bezier(.25, .1, .25, 1)', fill: 'both' });
      settle = animation;
      animation.onfinish = () => {
        if (settle !== animation || held) return;
        // The paused loop and the end of the ease have the same pose.
        cancelSettle();
        rest = null;
        loop.play();
      };
    }
    function hold(reason, active) {
      if (active) holds.add(reason); else holds.delete(reason);
      reconcile();
    }
    function currentAngle() {
      if (!turn) return angle;
      const progress = turn.effect?.getComputedTiming().progress;
      return turnFrom + (turnTo - turnFrom) * Math.max(0, Math.min(1, progress ?? 0));
    }
    function finishTurn() {
      if (turn) { turn.onfinish = null; turn.cancel(); turn = null; }
      angle = targetBack ? 180 : 0;
      flipper.style.transform = `rotateY(${angle}deg)`;
      options.onTurn?.(false);
      hold('turn', false);
    }
    function flip(back) {
      const from = currentAngle();
      targetBack = back;
      if (turn) { turn.onfinish = null; turn.cancel(); turn = null; }
      const to = back ? 180 : 0;
      if (!canAnimate() || Math.abs(to - from) < .001) { finishTurn(); return; }
      hold('turn', true);
      turnFrom = from; turnTo = to;
      angle = from;
      flipper.style.transform = `rotateY(${from}deg)`;
      const animation = flipper.animate([
        { transform: `rotateY(${from}deg)` }, { transform: `rotateY(${to}deg)` }
      ], { duration: Math.max(180, 780 * Math.abs(to - from) / 180), easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' });
      turn = animation;
      options.onTurn?.(true);
      animation.onfinish = () => { if (turn === animation) finishTurn(); };
    }
    function resetMotion() {
      finishTurn();
      cancelSettle();
      if (loop) { loop.cancel(); loop = null; }
      rest = null;
      idle.style.transform = flat;
      held = false;
      if (canAnimate()) {
        // Rejoin the idle movement from flat when the motion preference changes.
        startLoop(); loop.pause(); rest = getComputedStyle(idle).transform;
        settle = idle.animate([{ transform: flat }, { transform: holds.size ? flat : rest }], { duration: 700, easing: 'ease-in-out', fill: 'both' });
        const animation = settle;
        held = holds.size > 0;
        animation.onfinish = () => { if (settle === animation && !held) { cancelSettle(); rest = null; loop.play(); } };
      }
      options.onHold?.(holds.size > 0);
    }
    media.addEventListener('change', resetMotion);
    idle.style.transform = flat;
    flipper.style.transform = 'rotateY(0deg)';
    startLoop();
    return { hold, flip, finish: finishTurn, destroy() {
      media.removeEventListener('change', resetMotion);
      finishTurn(); cancelSettle(); loop?.cancel(); loop = null;
    } };
  };
})();
