import React, {useEffect, useRef, useState} from 'react';
import {api} from '../lib/api';
import {searchFirestoreCities} from '../lib/userProfileService';
import {formatBirthPlaceDisplay} from '../lib/validation';
import type {BirthPlace} from '../types/divtara';
import {Icon} from './SvgSprites';

interface PlaceAutocompleteProps {
  id: string;
  label?: string;
  value: string;
  selectedPlace: BirthPlace | null;
  onTextChange: (text: string) => void;
  onSelectPlace: (place: BirthPlace) => void;
  placeholder?: string;
}

export const PlaceAutocomplete: React.FC<PlaceAutocompleteProps> = ({
  id,
  label = 'Place of birth',
  value,
  selectedPlace,
  onTextChange,
  onSelectPlace,
  placeholder = 'Start typing your birth city or town',
}) => {
  const [suggestions, setSuggestions] = useState<BirthPlace[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchedOnce, setSearchedOnce] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setLoading(false);
      setSearchedOnce(false);
      return;
    }

    // If the text already matches the currently selected place, do not re-query
    if (selectedPlace && formatBirthPlaceDisplay(selectedPlace) === q) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    const currentReq = ++reqIdRef.current;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const firestoreHits = await searchFirestoreCities(q);
        if (reqIdRef.current !== currentReq) return;

        if (firestoreHits.length >= 4) {
          setSuggestions(firestoreHits);
          setSearchedOnce(true);
          setLoading(false);
          return;
        }

        const serverRes = await api.searchPlaces(q);
        if (reqIdRef.current !== currentReq) return;

        const merged: BirthPlace[] = [...firestoreHits];
        const seen = new Set(
          firestoreHits.map((p) => `${p.city.toLowerCase()}|${p.state.toLowerCase()}`)
        );
        for (const item of serverRes.places) {
          const key = `${item.city.toLowerCase()}|${item.state.toLowerCase()}`;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(item);
          }
          if (merged.length >= 8) break;
        }

        setSuggestions(merged);
        setSearchedOnce(true);
      } catch {
        if (reqIdRef.current === currentReq) {
          setSuggestions([]);
          setSearchedOnce(true);
        }
      } finally {
        if (reqIdRef.current === currentReq) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, selectedPlace]);

  const handleSelect = (place: BirthPlace) => {
    onSelectPlace(place);
    onTextChange(formatBirthPlaceDisplay(place));
    setOpen(false);
    setSuggestions([]);
  };

  return (
    <div className="fld ac-wrap" ref={wrapRef}>
      <label htmlFor={id}>{label}</label>
      <input
        className="inp"
        id={id}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => {
          if (value.trim().length >= 2) setOpen(true);
        }}
        onChange={(e) => {
          onTextChange(e.target.value);
          setOpen(true);
        }}
      />

      {open && (loading || suggestions.length > 0 || (searchedOnce && value.trim().length >= 2)) && (
        <div className="ac-list" role="listbox" aria-label="Place suggestions">
          {loading && <div className="ac-status">Searching places…</div>}
          {!loading &&
            suggestions.map((place) => {
              const subtitle = [place.state, place.country].filter(Boolean).join(', ');
              return (
                <button
                  key={`${place.city}-${place.state}-${place.lat}-${place.lng}`}
                  type="button"
                  role="option"
                  className="ac-item"
                  onClick={() => handleSelect(place)}
                >
                  <b>{place.city}</b>
                  <span>{subtitle}</span>
                </button>
              );
            })}
          {!loading && searchedOnce && suggestions.length === 0 && (
            <div className="ac-status">No matching city found. Try a nearby town or district.</div>
          )}
        </div>
      )}

      {selectedPlace && (
        <div className="chips" style={{marginTop: '8px'}}>
          <span className="chip ok">
            <Icon name="check" /> {selectedPlace.city} found
          </span>
        </div>
      )}
    </div>
  );
};
