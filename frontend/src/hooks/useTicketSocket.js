import { useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { createInitialDemoTickets, classifyAndDraftDemoTicket } from '../data/demoTriage';

function resolveInitialApiBase() {
  const params = new URLSearchParams(window.location.search);
  const paramApi = params.get('api');
  if (paramApi) return paramApi.trim().replace(/\/+$/, '');

  const savedApi = localStorage.getItem('triage_api_url');
  if (savedApi) return savedApi.trim().replace(/\/+$/, '');

  if (import.meta.env.DEV) {
    return '';
  }

  return null; // Production static build (GitHub Pages / Vercel): start directly in Interactive Demo without 404 probes
}

export const useTicketSocket = () => {
  const [apiBase, setApiBase] = useState(resolveInitialApiBase);
  const [apiVerified, setApiVerified] = useState(false);
  const [tickets, setTickets] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [activeTicketId, setActiveTicketId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(() => resolveInitialApiBase() === null);
  const timersRef = useRef([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }, []);

  const enterDemoMode = useCallback(() => {
    clearTimers();
    const initial = createInitialDemoTickets();
    setIsDemoMode(true);
    setIsConnected(true);
    setTickets(initial);
    setActiveTicketId(initial[0].id);
    setLoading(false);

    // Animate the 2 in-flight sample tickets (tkt-002 processing, tkt-004 pending) so visitors see real-time progression
    const t1 = setTimeout(() => {
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== 'tkt-002') return t;
          const res = classifyAndDraftDemoTicket(t.raw_text, t.customer_mail, prev);
          return { ...t, status: 'completed', ...res };
        })
      );
    }, 1500);

    const t2 = setTimeout(() => {
      setTickets((prev) =>
        prev.map((t) => (t.id === 'tkt-004' ? { ...t, status: 'processing' } : t))
      );
    }, 1800);

    const t3 = setTimeout(() => {
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== 'tkt-004') return t;
          const res = classifyAndDraftDemoTicket(t.raw_text, t.customer_mail, prev);
          return { ...t, status: 'completed', ...res };
        })
      );
    }, 3200);

    timersRef.current.push(t1, t2, t3);
  }, [clearTimers]);

  useEffect(() => {
    if (apiBase === null) {
      const id = setTimeout(() => enterDemoMode(), 0);
      return () => {
        clearTimeout(id);
        clearTimers();
      };
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    fetch(`${apiBase}/api/tickets?limit=50`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const list = data.tickets || [];
        setTickets(list);
        setActiveTicketId(list[0]?.id || null);
        setIsDemoMode(false);
        setApiVerified(true);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setApiVerified(false);
        enterDemoMode();
      })
      .finally(() => clearTimeout(timeout));

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
      clearTimers();
    };
  }, [apiBase, enterDemoMode, clearTimers]);

  useEffect(() => {
    if (isDemoMode || !apiVerified || apiBase === null) return undefined;

    const socket = apiBase ? io(apiBase) : io();

    socket.on('connect', () => setIsConnected(true));
    socket.on('disconnect', () => setIsConnected(false));
    socket.on('ticket_new', (newTicket) => {
      setTickets((prev) => (prev.some((t) => t.id === newTicket.id) ? prev : [newTicket, ...prev]));
    });
    socket.on('ticket_resolved', (updatedTicket) => {
      setTickets((prev) => prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t)));
    });

    return () => {
      socket.disconnect();
    };
  }, [isDemoMode, apiVerified, apiBase]);

  const createTicket = useCallback(
    async (customerMail, rawText) => {
      if (isDemoMode) {
        const newId = `tkt-${String(Date.now()).slice(-4)}`;
        const demoTicket = {
          id: newId,
          customer_mail: customerMail,
          raw_text: rawText,
          status: 'pending',
          created_at: new Date().toISOString(),
          drafted_response: '',
          classification: null,
          trace: null
        };

        setTickets((prev) => [demoTicket, ...prev]);
        setActiveTicketId(newId);

        const p1 = setTimeout(() => {
          setTickets((prev) =>
            prev.map((t) => (t.id === newId ? { ...t, status: 'processing' } : t))
          );
        }, 700);

        const p2 = setTimeout(() => {
          setTickets((prev) =>
            prev.map((t) => {
              if (t.id !== newId) return t;
              const result = classifyAndDraftDemoTicket(rawText, customerMail, prev);
              return { ...t, status: 'completed', ...result };
            })
          );
        }, 1700);

        timersRef.current.push(p1, p2);
        return { ok: true, demo: true };
      }

      const prefix = apiBase || '';
      const res = await fetch(`${prefix}/api/data`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_mail: customerMail,
          raw_text: rawText,
          status: 'pending'
        })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setActiveTicketId((prev) => prev || data.record?.id || null);
      return { ok: true, demo: false };
    },
    [isDemoMode, apiBase]
  );

  const saveOverride = useCallback(
    async (ticketId, payload) => {
      if (isDemoMode) {
        setTickets((prev) =>
          prev.map((t) => (t.id === ticketId ? { ...t, ...payload, status: 'completed' } : t))
        );
        return { ok: true };
      }

      const prefix = apiBase || '';
      const res = await fetch(`${prefix}/api/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'completed', ...payload })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setTickets((prev) => prev.map((t) => (t.id === data.record.id ? data.record : t)));
      return { ok: true };
    },
    [isDemoMode, apiBase]
  );

  const deleteTicket = useCallback(
    async (ticketId) => {
      if (!isDemoMode) {
        const prefix = apiBase || '';
        const res = await fetch(`${prefix}/api/tickets/${ticketId}`, { method: 'DELETE' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      }
      setTickets((prev) => {
        const remaining = prev.filter((t) => t.id !== ticketId);
        setActiveTicketId((curr) => (curr === ticketId ? remaining[0]?.id || null : curr));
        return remaining;
      });
    },
    [isDemoMode, apiBase]
  );

  const connectBackend = useCallback(
    async (url) => {
      const clean = url.trim().replace(/\/+$/, '');
      if (!clean) {
        localStorage.removeItem('triage_api_url');
        setApiVerified(false);
        setApiBase(null);
        enterDemoMode();
        return { connected: false, message: 'Switched to built-in Interactive Demo mode.' };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      try {
        const res = await fetch(`${clean}/api/tickets?limit=50`, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        localStorage.setItem('triage_api_url', clean);
        setIsDemoMode(false);
        setApiBase(clean);
        return { connected: true, message: `Connected to live backend (${clean}).` };
      } catch (err) {
        return {
          connected: false,
          message: `Could not reach ${clean} (${err.message}). Staying in Interactive Demo mode.`
        };
      } finally {
        clearTimeout(timeout);
      }
    },
    [enterDemoMode]
  );

  const switchToDemo = useCallback(() => {
    localStorage.removeItem('triage_api_url');
    setApiVerified(false);
    setApiBase(null);
    enterDemoMode();
  }, [enterDemoMode]);

  const activeTicket = tickets.find((t) => t.id === activeTicketId) || null;

  return {
    tickets,
    isConnected,
    activeTicket,
    setActiveTicketId,
    loading,
    isDemoMode,
    apiBase,
    createTicket,
    saveOverride,
    deleteTicket,
    connectBackend,
    switchToDemo,
    resetDemo: enterDemoMode
  };
};
