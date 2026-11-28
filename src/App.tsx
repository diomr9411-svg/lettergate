import { useEffect } from 'react';
import { FileText, History, Lock } from 'lucide-react';
import { Button } from './ui/Button';
import { Callout } from './ui/Callout';
import { EmptyState } from './ui/EmptyState';
import { InfoPopover } from './ui/InfoPopover';
import { LoadingBlock } from './ui/LoadingBlock';
import { SectionCard } from './ui/SectionCard';
import { ThemeToggle } from './ui/ThemeToggle';
import { CloudAnswer } from './features/CloudAnswer';
import { EnvStatus } from './features/EnvStatus';
import { LedgerPanel } from './features/LedgerPanel';
import { LetterInput } from './features/LetterInput';
import { PrivacyPanel } from './features/PrivacyPanel';
import { ReadingNote } from './features/ReadingNote';
import { ResultCard } from './features/ResultCard';
import { errorCopy, isDeadEnd } from './features/messages';
import { SAMPLES } from './features/samples';
import { useLetterGate } from './features/useLetterGate';

export function App() {
  const g = useLetterGate();
  const hasText = g.raw.trim() !== '';

  useEffect(() => {
    document.title = 'LetterGate - understand a German letter, privately';
  }, []);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to the content
      </a>

      <header className="app__header">
        <div className="app__header-inner">
          <div className="app__brand">
            <span className="wordmark">LetterGate</span>
            <h1 className="page-title">Understand a German letter, privately</h1>
            <InfoPopover label="About LetterGate">
              <p className="card__title">How it works</p>
              <p>
                You paste a German official letter. Rules on your device hide names, addresses, IDs and bank details. The
                AI on your device reads the masked text and shows the deadline, the amount and what to do, each with the
                sentence it came from.
              </p>
              <p>
                If you want deeper help, you press a cloud button. Only the masked text is sent, and your real names are
                put back on your device afterwards.
              </p>
              <p className="note">
                It explains what a letter says. It is not legal advice. Only fictional sample letters are included.
              </p>
            </InfoPopover>
          </div>
          <div className="app__tools">
            <EnvStatus
              nano={g.nano}
              progress={g.progress}
              online={g.online}
              cloudBlocked={g.cloudBlocked}
              onDownload={() => void g.downloadModel()}
            />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="main" className="page">
        <div className="page__input">
          <LetterInput
            raw={g.raw}
            busy={g.phase === 'reading'}
            readMode={g.readMode}
            canRead={g.canRead}
            nano={g.nano}
            recordedOffered={g.recordedOffered}
            sampleError={g.sampleError}
            onChange={g.changeRaw}
            onAnalyze={() => void g.analyze()}
            onShowRecorded={() => void g.showRecorded()}
            onClear={g.clear}
            onSample={(file) => void g.chooseSample(file)}
          />
        </div>

        <div className="page__results">
          {!hasText && g.phase === 'idle' && (
            <EmptyState icon={<Lock className="icon icon--lg" aria-hidden="true" />} title="Start with a letter">
              <p className="muted">
                Paste the text of a German letter on the left, or try a fictional sample. Personal data is hidden on your
                device before any AI reads it.
              </p>
              <div className="action-list">
                {SAMPLES.slice(0, 3).map((s) => (
                  <Button
                    key={s.file}
                    tone={s === SAMPLES[0] ? 'primary' : 'neutral'}
                    icon={<FileText className="icon" aria-hidden="true" />}
                    onClick={() => void g.chooseSample(s.file)}
                  >
                    {s.label}
                  </Button>
                ))}
              </div>
            </EmptyState>
          )}

          {g.phase === 'reading' && (
            <SectionCard title="What the letter says">
              <LoadingBlock
                label={g.readMode === 'device' ? 'Reading the letter on your device' : 'Reading the letter with the masked text'}
                tall
              />
              {g.readMode === 'device' && <ReadingNote />}
            </SectionCard>
          )}

          {g.phase === 'error' && g.error && (
            <Callout tone="error" title={errorCopy(g.error.code, g.nano).title}>
              <p>{errorCopy(g.error.code, g.nano).body}</p>
              {!isDeadEnd(g.error.code, g.nano) && (
                <div>
                  {g.error.code === 'no-on-device-model' ? (
                    <Button tone="primary" loading={g.progress !== null} pendingLabel="Downloading..." onClick={() => void g.downloadModel()}>
                      Download the on-device model
                    </Button>
                  ) : (
                    <Button onClick={() => void g.analyze()}>Try again</Button>
                  )}
                </div>
              )}
              {g.recordedOffered && (
                <div>
                  <Button icon={<History className="icon" aria-hidden="true" />} onClick={() => void g.showRecorded()}>
                    See a recorded read of this sample
                  </Button>
                </div>
              )}
            </Callout>
          )}

          {g.phase === 'done' && g.view && <ResultCard view={g.view} where={g.cardWhere} items={g.cardItems} />}

          {hasText && (
            <PrivacyPanel
              masked={g.masked}
              hidden={g.hidden}
              cloudReason={g.cloudReason}
              workingTask={g.cloud.phase === 'working' ? g.cloud.task : null}
              onAddHidden={g.addHidden}
              onRemoveHidden={g.removeHidden}
              onAsk={(task) => void g.askCloud(task)}
            />
          )}

          <CloudAnswer cloud={g.cloud} onRetry={() => g.cloud.task && void g.askCloud(g.cloud.task)} />

          {g.ledger.length > 0 && <LedgerPanel entries={g.ledger} />}
        </div>
      </main>

      <footer className="app__footer">
        <div className="app__footer-inner">
          Fictional sample letters only. Open source, Apache-2.0. Built for #BuildHybridAI 2026 with Firebase AI Logic.
        </div>
      </footer>
    </div>
  );
}
