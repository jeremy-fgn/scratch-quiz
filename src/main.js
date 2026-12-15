import { loadState, saveProfile, appendHistory, clearHistory } from './core/storage.js';
import { createSession } from './core/session.js';
import { CLASSIC_QUESTIONS } from './data/classic-questions.js';
import { DEMO_QUESTIONS } from './data/demo-questions.js';
import { TIERLISTS } from './data/tierlists.js';
import { getAvailableDemoIds } from './demos/registry.js';
import { mountSetupView } from './ui/setup-view.js';
import { mountHeaderBar } from './ui/header-bar.js';
import { mountClassicView } from './ui/classic-view.js';
import { mountDemoView } from './ui/demo-view.js';
import { mountTierlistView } from './ui/tierlist-view.js';
import { mountSummaryView } from './ui/summary-view.js';

function initApp() {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  appRoot.innerHTML = '';
  const shell = document.createElement('div');
  shell.className = 'app-shell';

  const headerSlot = document.createElement('div');
  headerSlot.hidden = true;

  const viewSlot = document.createElement('main');

  shell.appendChild(headerSlot);
  shell.appendChild(viewSlot);
  appRoot.appendChild(shell);

  let activeHeader = null;
  let activeView = null;

  const cleanupView = () => {
    if (activeView) {
      activeView.destroy();
      activeView = null;
    }
  };

  const cleanupHeader = () => {
    if (activeHeader) {
      activeHeader.destroy();
      activeHeader = null;
    }
    headerSlot.hidden = true;
  };

  const showSetup = () => {
    cleanupView();
    cleanupHeader();

    const state = loadState();
    const availableDemoIds = getAvailableDemoIds();
    const availableDemoCount = availableDemoIds instanceof Set
      ? availableDemoIds.size
      : Array.isArray(availableDemoIds)
        ? availableDemoIds.length
        : 0;

    activeView = mountSetupView(viewSlot, {
      state,
      availableDemoCount,
      onStart: ({ username, avatar, targetCount }) => {
        const nextState = saveProfile(username, avatar);
        startQuiz(nextState.profile, targetCount);
      },
      onClearHistory: () => {
        clearHistory();
      },
    });
  };

  const startQuiz = (profile, targetCount) => {
    cleanupView();
    cleanupHeader();

    const availableDemoIds = getAvailableDemoIds();
    const session = createSession({
      targetCount,
      classicQuestions: CLASSIC_QUESTIONS,
      demoQuestions: DEMO_QUESTIONS,
      tierlists: TIERLISTS,
      availableDemoIds,
    });

    headerSlot.hidden = false;
    activeHeader = mountHeaderBar(headerSlot, {
      profile,
      onQuit: () => showSetup(),
    });
    activeHeader.update(session.getProgress());

    const finishQuiz = () => {
      cleanupView();
      cleanupHeader();

      const summary = session.getSummary();
      appendHistory({
        date: new Date().toISOString(),
        questionCount: summary.targetCount,
        firstTryCorrect: summary.firstTryCorrect,
        totalScored: summary.totalScored,
        accuracyPct: summary.accuracyPct,
        tierlistsCompleted: summary.completedTierlists.length,
      });

      activeView = mountSummaryView(viewSlot, {
        profile,
        summary,
        onPlayAgain: () => showSetup(),
      });
    };

    const renderCurrentItem = () => {
      cleanupView();

      if (session.isComplete()) {
        finishQuiz();
        return;
      }

      const entry = session.getCurrent();
      if (!entry) {
        finishQuiz();
        return;
      }

      activeHeader?.update(session.getProgress());

      const type = entry.item?.type;
      const handleAnswer = (isCorrect) => {
        session.recordAnswer(isCorrect);
        activeHeader?.update(session.getProgress());
      };

      if (type === 'classic') {
        activeView = mountClassicView(viewSlot, {
          entry,
          onAnswer: handleAnswer,
          onNext: renderCurrentItem,
        });
        return;
      }

      if (type === 'demo') {
        activeView = mountDemoView(viewSlot, {
          entry,
          onAnswer: handleAnswer,
          onNext: renderCurrentItem,
        });
        return;
      }

      if (type === 'tierlist') {
        activeView = mountTierlistView(viewSlot, {
          tierlist: entry.item,
          onSubmit: (placements) => {
            session.recordTierlist(entry.item.id, placements);
            activeHeader?.update(session.getProgress());
            renderCurrentItem();
          },
        });
        return;
      }

      // Defensive fallback if an unknown item type appears
      session.recordAnswer(true);
      renderCurrentItem();
    };

    renderCurrentItem();
  };

  const showDemoSandbox = (demoId) => {
    const item = DEMO_QUESTIONS.find((q) => q.demoId === demoId || q.id === demoId);
    if (!item) {
      showSetup();
      return;
    }

    cleanupView();
    cleanupHeader();

    headerSlot.hidden = false;
    const bar = document.createElement('header');
    bar.className = 'app-header';
    bar.innerHTML = `
      <div class="avatar-pill">
        <span class="avatar-emoji">🧪</span>
        <span class="player-name">Demo Sandbox</span>
      </div>
      <div class="progress-wrap">
        <div class="progress-meta">
          <span class="progress-label">${item.demoId}</span>
        </div>
      </div>
      <button type="button" class="btn btn-ghost">← Back to Quiz</button>
    `;

    const backBtn = bar.querySelector('button');
    const handleBack = () => {
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {}
      showSetup();
    };
    backBtn.addEventListener('click', handleBack);

    headerSlot.innerHTML = '';
    headerSlot.appendChild(bar);
    activeHeader = {
      update() {},
      destroy() {
        backBtn.removeEventListener('click', handleBack);
        headerSlot.innerHTML = '';
      },
    };

    activeView = mountDemoView(viewSlot, {
      entry: {
        uid: `sandbox-${item.demoId}`,
        item,
        attempts: 0,
        everMissed: false,
        firstTry: null,
      },
      onAnswer: () => {},
      onNext: () => showDemoSandbox(demoId),
    });
  };

  const demoParam = new URLSearchParams(window.location.search).get('demo');
  if (demoParam) {
    showDemoSandbox(demoParam.trim());
  } else {
    showSetup();
  }
}

initApp();
