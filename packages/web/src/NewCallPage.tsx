import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from './api';
import DownloadIcon from './assets/download-simple.svg?react';
import NavBar from './components/NavBar';

export default function NewCallPage() {
  const navigate = useNavigate();
  const [customerName, setCustomerName] = useState('');
  const [topic, setTopic] = useState('');
  const [messagesString, setMessagesString] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const onFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      setMessagesString((ev.target?.result as string) ?? '');
    };
    reader.readAsText(file);
    // Reset file input value
    e.target.value = '';
  };

  const onClick = async () => {
    setError(null);
    try {
      const response = await api.createCall({
        callData: {
          customerName,
          topic,
        },
        messageData: JSON.parse(messagesString),
      });

      if ('error' in response) {
        throw new Error(response.error.message);
      }

      await navigate(`/calls/${response.callId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  return (
    <div className="min-h-screen w-full">
      <NavBar />
      <main className="flex flex-col gap-4 px-8 py-8 max-w-3xl mx-auto w-full">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold font-[Montserrat]">Import a call</h1>
          <span className="text-sm text-secondary">
            Add a transcript and we'll score every message so you can review it and practice.
          </span>
        </div>

        <div className="card rounded-xl overflow-hidden">
          <div className="flex flex-col gap-4 p-6">
            <div className="grid grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Customer name</span>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Shayan Bhatti"
                  className="rounded-lg border border-border bg-base px-3 py-2 text-sm focus:outline-none focus:border-secondary"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Topic</span>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Subscription cancellation"
                  className="rounded-lg border border-border bg-base px-3 py-2 text-sm focus:outline-none focus:border-secondary"
                />
              </label>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">
                  Transcript <span className="font-normal text-secondary">(JSON)</span>
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1 text-xs text-primary hover:underline hover:cursor-pointer"
                >
                  <DownloadIcon width={12} height={12} />
                  Upload .json file
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={onFileUpload}
                  className="hidden"
                />
              </div>
              <textarea
                value={messagesString}
                onChange={(e) => setMessagesString(e.target.value)}
                placeholder='[{ "role": "agent", "content": "Hello, how can I help?", "createdAt": "2026-11-25T17:00:00Z" }, …]'
                rows={14}
                className="rounded-lg border border-border bg-base px-3 py-2 text-sm font-mono focus:outline-none focus:border-secondary resize-y"
              />
              <span className="text-xs text-secondary">
                Paste the transcript JSON or upload a .json file.
              </span>
              {error && (
                <p role="alert" className="text-sm text-red-600">
                  {error}
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 px-6 py-3 border-t border-border">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold hover:cursor-pointer hover:bg-base transition-colors duration-150"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onClick}
              disabled={!customerName || !topic || !messagesString}
              className="rounded-lg px-4 py-2 text-sm font-semibold transition-colors duration-150 disabled:bg-tertiary disabled:text-secondary disabled:cursor-not-allowed bg-primary text-inverse hover:cursor-pointer hover:bg-primary/80"
            >
              Analyze call
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
