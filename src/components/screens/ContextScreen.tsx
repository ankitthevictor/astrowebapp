import React, {useState} from 'react';
import {useAppStore} from '../../store/useAppStore';

export const ContextScreen: React.FC = () => {
  const {state, setContextOption, setNote, goScreen, completeOnboarding} = useAppStore();
  const questions = state.onboarding?.contextQuestions[state.sit] ?? [];
  const selected = state.ctx[state.sit];
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (saving) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      const result = await completeOnboarding();
      if (!result.ok) {
        setErrorMsg(result.error);
        setSaving(false);
      }
    } catch {
      setErrorMsg('Could not save your details right now. Please try again.');
      setSaving(false);
    }
  };

  return (
    <div className="flow flow-step">
      <div className="flow-inner">
        <div className="sth">
          <div className="stp">
            <i className="d" />
            <i className="d" />
            <i className="d" />
          </div>
          <div className="stxt">Step 3 of 3</div>
        </div>

        <div className="flow-pad">
          <h1 className="big" style={{fontSize: '25px'}}>
            Your life right now
          </h1>
          <p className="cs">So your plan fits your real situation, not just your chart.</p>

          {questions.map((q, qi) => (
            <div className="q" key={q.label}>
              <div className="ql">{q.label}</div>
              <div className="opts">
                {q.options.map((opt, oi) => (
                  <button
                    key={opt.label}
                    type="button"
                    className="opt"
                    aria-pressed={selected[qi] === oi}
                    onClick={() => setContextOption(qi, oi)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div className="fld">
            <label htmlFor="f-note">Anything else we should know? (optional)</label>
            <input
              className="inp"
              id="f-note"
              value={state.note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={90}
              placeholder="e.g. Moving to Pune next year"
            />
          </div>

          {errorMsg && (
            <div className="errbox" role="alert">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="fixed">
          <button
            type="button"
            className="btn gold"
            disabled={saving}
            onClick={handleSubmit}
          >
            {saving ? 'Saving your details…' : 'Create my summary'}
          </button>
          <button
            type="button"
            className="back"
            style={{justifySelf: 'center'}}
            disabled={saving}
            onClick={() => goScreen('situation')}
          >
            Back
          </button>
        </div>
      </div>
    </div>
  );
};
