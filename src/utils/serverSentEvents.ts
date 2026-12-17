export type ServerSentEvent = {
  event: string;
  data: string;
};

/**
 * Incremental parser for a text/event-stream body. Feed it text as it
 * arrives (chunks may cut lines in two); it returns the events completed so
 * far. Only `event:` and `data:` fields matter here; comments and ids are
 * ignored.
 */
export const createServerSentEventParser = () => {
  let buffer = '';
  let eventName = '';
  let dataLines: string[] = [];

  const dispatch = (events: ServerSentEvent[]) => {
    if (dataLines.length > 0) {
      events.push({ event: eventName || 'message', data: dataLines.join('\n') });
    }
    eventName = '';
    dataLines = [];
  };

  const readLine = (line: string, events: ServerSentEvent[]) => {
    if (line === '') {
      dispatch(events);
      return;
    }
    if (line.startsWith(':')) {
      return;
    }
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) {
      value = value.slice(1);
    }
    if (field === 'event') {
      eventName = value;
    } else if (field === 'data') {
      dataLines.push(value);
    }
  };

  return {
    push(text: string): ServerSentEvent[] {
      const events: ServerSentEvent[] = [];
      buffer += text;
      const lines = buffer.split(/\r\n|\r|\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        readLine(line, events);
      }
      return events;
    },
    /** The last event, when the stream ended without a blank line after it. */
    flush(): ServerSentEvent[] {
      const events: ServerSentEvent[] = [];
      if (buffer) {
        readLine(buffer, events);
        buffer = '';
      }
      dispatch(events);
      return events;
    },
  };
};
