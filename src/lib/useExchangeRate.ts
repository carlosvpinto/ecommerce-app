"use client";

import { useEffect, useState } from "react";

let cachedRate: number | null = null;
let inflightPromise: Promise<number | null> | null = null;

function fetchExchangeRateOnce(): Promise<number | null> {
  if (cachedRate !== null) return Promise.resolve(cachedRate);
  if (inflightPromise) return inflightPromise;

  inflightPromise = fetch("/api/exchange-rate")
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const rate = typeof data?.rate === "number" ? data.rate : null;
      if (rate !== null) {
        cachedRate = rate;
      }
      return rate;
    })
    .catch(() => null)
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function useExchangeRate(): number | null {
  const [rate, setRate] = useState<number | null>(() => cachedRate);

  useEffect(() => {
    if (cachedRate !== null) return;
    let active = true;
    fetchExchangeRateOnce().then((value) => {
      if (active && value !== null) {
        setRate(value);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return rate;
}
