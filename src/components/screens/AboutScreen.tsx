import React, {useState} from 'react';
import {
  isAtLeast18,
  isValidBirthDateFormat,
  isValidBirthPlace,
  isValidBirthTime,
  isValidName,
} from '../../lib/validation';
import {useAppStore} from '../../store/useAppStore';
import type {TimeConfidence} from '../../types/divtara';
import {PlaceAutocomplete} from '../PlaceAutocomplete';

const CONFIDENCE_OPTIONS: {value: TimeConfidence; label: string}[] = [
  {value: 'exact', label: 'Exact'},
  {value: 'approximate', label: 'Approximate'},
  {value: 'unknown', label: 'Unknown'},
];

export const AboutScreen: React.FC = () => {
  const {
    state,
    setName,
    setDob,
    setTob,
    setTimeConfidence,
    setPob,
    setBirthPlace,
    goScreen,
  } = useAppStore();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleContinue = () => {
    setErrorMsg(null);
    if (!isValidName(state.name)) {
      setErrorMsg('Please enter your name.');
      return;
    }
    if (!isValidBirthDateFormat(state.dob)) {
      setErrorMsg('Please enter a valid date of birth.');
      return;
    }
    if (!isAtLeast18(state.dob)) {
      setErrorMsg('This service is available for adults aged 18 or older.');
      return;
    }
    const birthTimeVal = state.timeConfidence === 'unknown' ? null : state.tob;
    if (!isValidBirthTime(birthTimeVal, state.timeConfidence)) {
      setErrorMsg('Please enter your time of birth, or choose "Unknown".');
      return;
    }
    if (!isValidBirthPlace(state.birthPlace)) {
      setErrorMsg('Please pick your birth place from the suggestions list.');
      return;
    }
    goScreen('situation');
  };

  return (
    <div className="flow flow-step">
      <div className="flow-inner">
        <div className="sth">
          <div className="stp">
            <i className="d" />
            <i />
            <i />
          </div>
          <div className="stxt">Step 1 of 3</div>
        </div>

        <div className="flow-pad">
          <h1 className="big" style={{fontSize: '25px'}}>
            About you
          </h1>
          <p className="cs">We use this to read your birth chart.</p>

          <div className="fld">
            <label htmlFor="f-name">Your name</label>
            <input
              className="inp"
              id="f-name"
              value={state.name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              placeholder="e.g. Ananya"
              autoComplete="name"
            />
          </div>

          <div className="two">
            <div className="fld">
              <label htmlFor="f-dob">Date of birth</label>
              <input
                className="inp"
                id="f-dob"
                type="date"
                value={state.dob}
                onChange={(e) => setDob(e.target.value)}
              />
            </div>
            <div className="fld">
              <label htmlFor="f-tob">Time of birth</label>
              <input
                className="inp"
                id="f-tob"
                type="time"
                value={state.timeConfidence === 'unknown' ? '' : state.tob}
                disabled={state.timeConfidence === 'unknown'}
                onChange={(e) => setTob(e.target.value)}
              />
            </div>
          </div>

          <div className="q">
            <div className="ql">How sure are you of your birth time?</div>
            <div className="opts">
              {CONFIDENCE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className="opt"
                  aria-pressed={state.timeConfidence === opt.value}
                  onClick={() => setTimeConfidence(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <PlaceAutocomplete
            id="f-pob"
            value={state.pob}
            selectedPlace={state.birthPlace}
            onTextChange={setPob}
            onSelectPlace={setBirthPlace}
          />

          <p className="cs" style={{marginTop: '12px'}}>
            Not sure of your birth time? Choose Unknown and your guide can help you refine it
            later.
          </p>

          {errorMsg && (
            <div className="errbox" role="alert">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="fixed">
          <button type="button" className="btn" onClick={handleContinue}>
            Continue
          </button>
        </div>
      </div>
    </div>
  );
};
