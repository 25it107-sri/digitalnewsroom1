import { useEffect, useState } from 'react';
import { getPublic, PublicApiError } from './api';

export interface RemoteState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

export function usePublicData<T>(path: string | null): RemoteState<T> {
  const [state, setState] = useState<RemoteState<T>>({ data: null, error: null, loading: !!path });

  useEffect(() => {
    let active = true;
    if (!path) {
      setState({ data: null, error: null, loading: false });
      return () => {
        active = false;
      };
    }

    setState({ data: null, error: null, loading: true });
    getPublic<T>(path)
      .then((data) => {
        if (active) setState({ data, error: null, loading: false });
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            data: null,
            error: error instanceof PublicApiError ? error.message : 'Something went wrong while loading this page.',
            loading: false,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [path]);

  return state;
}
