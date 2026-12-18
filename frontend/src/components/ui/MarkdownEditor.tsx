import { useState } from 'react';
import Markdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';

interface MarkdownViewerProps {
  content: string;
  emptyPlaceholder?: string;
}

export function MarkdownViewer({
  content,
  emptyPlaceholder = 'No description provided.',
}: MarkdownViewerProps) {
  if (!content.trim()) {
    return <p className="text-xs italic text-[#8B92A5]">{emptyPlaceholder}</p>;
  }

  return (
    <div className="prose prose-invert prose-sm max-w-none break-words text-[#F4F5F7] prose-p:leading-6 prose-pre:overflow-x-auto prose-pre:rounded-lg prose-pre:border prose-pre:border-[#262B38] prose-pre:bg-[#0D1017] prose-code:rounded prose-code:bg-[#1F2430] prose-code:px-1 prose-code:py-0.5 prose-code:font-mono prose-code:text-xs prose-a:text-[#818CF8]">
      <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
        {content}
      </Markdown>
    </div>
  );
}

interface MarkdownEditorProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  disabled?: boolean;
}

export function MarkdownEditor({
  id,
  value,
  onChange,
  placeholder = 'Write Markdown description...',
  rows = 5,
  disabled = false,
}: MarkdownEditorProps) {
  const [tab, setTab] = useState<'write' | 'preview'>('write');

  return (
    <div className="overflow-hidden rounded-md border border-[#262B38] bg-[#0D1017]">
      <div className="flex items-center justify-between border-b border-[#262B38] bg-[#181C26] px-2.5 py-1.5">
        <div className="flex gap-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'write'}
            onClick={() => setTab('write')}
            className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              tab === 'write'
                ? 'bg-[#6366F1]/18 text-[#F4F5F7]'
                : 'text-[#A1A7B5] hover:text-[#F4F5F7]'
            }`}
          >
            Write
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'preview'}
            onClick={() => setTab('preview')}
            className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              tab === 'preview'
                ? 'bg-[#6366F1]/18 text-[#F4F5F7]'
                : 'text-[#A1A7B5] hover:text-[#F4F5F7]'
            }`}
          >
            Preview
          </button>
        </div>
        <span className="text-[11px] text-[#8B92A5]">Markdown supported</span>
      </div>

      {tab === 'write' ? (
        <textarea
          id={id}
          rows={rows}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full resize-y bg-[#0D1017] p-3 text-sm leading-6 text-[#F4F5F7] placeholder:text-[#6E7585] focus:outline-none disabled:opacity-60"
        />
      ) : (
        <div className="min-h-[120px] p-3">
          <MarkdownViewer content={value} emptyPlaceholder="Nothing to preview yet." />
        </div>
      )}
    </div>
  );
}
