import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_SHOP_LAYOUT_BLOCKS,
  type ShopBlockCtaTarget,
  type ShopFeatureHighlight,
  type ShopSectionBlock,
} from '../types/firsty';

interface ShopPageBuilderProps {
  blocks: ShopSectionBlock[];
  onChangeBlocks: (next: ShopSectionBlock[]) => void;
  announcementText: string;
  onChangeAnnouncementText: (val: string) => void;
  heroEyebrow: string;
  onChangeHeroEyebrow: (val: string) => void;
  heroHeadline: string;
  onChangeHeroHeadline: (val: string) => void;
  tagline: string;
  onChangeTagline: (val: string) => void;
  heroCtaLabel: string;
  onChangeHeroCtaLabel: (val: string) => void;
  highlights: ShopFeatureHighlight[];
  onChangeHighlight: (index: number, field: 'title' | 'detail', value: string) => void;
}

const BLOCK_TYPE_DESCRIPTIONS: Record<ShopSectionBlock['type'], string> = {
  announcement: 'Slim top announcement bar with optional status message.',
  hero: 'Main headline, imagery, and primary call-to-action.',
  trip_finder: 'Interactive "Where do you travel, where do you stay?" plan matcher.',
  quick_pick: 'One-click trip duration tabs (Weekend, 1 Week, 2 Weeks, 1 Month).',
  catalog: 'Searchable multi-continent tariff cards / comparison grid.',
  highlights: 'Three numbered 01–03 value pillars.',
  custom_banner: 'Custom editorial info, promo, or FAQ banner.',
};

export function ShopPageBuilder({
  blocks,
  onChangeBlocks,
  announcementText,
  onChangeAnnouncementText,
  heroEyebrow,
  onChangeHeroEyebrow,
  heroHeadline,
  onChangeHeroHeadline,
  tagline,
  onChangeTagline,
  heroCtaLabel,
  onChangeHeroCtaLabel,
  highlights,
  onChangeHighlight,
}: ShopPageBuilderProps) {
  const [selectedId, setSelectedId] = useState<string>(() => blocks[0]?.id || 'block-hero');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const selectedBlock =
    blocks.find((b) => b.id === selectedId) || blocks[0] || DEFAULT_SHOP_LAYOUT_BLOCKS[0];

  const moveBlock = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= blocks.length || fromIndex === toIndex) return;
    const next = [...blocks];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onChangeBlocks(next);
  };

  const toggleBlockVisibility = (id: string) => {
    onChangeBlocks(blocks.map((b) => (b.id === id ? { ...b, visible: !b.visible } : b)));
  };

  const updateSelectedBlock = (patch: Partial<ShopSectionBlock>) => {
    if (!selectedBlock) return;
    onChangeBlocks(
      blocks.map((b) => (b.id === selectedBlock.id ? { ...b, ...patch } : b))
    );
  };

  const handleAddCustomBanner = () => {
    if (blocks.length >= 12) return;
    const newId = `block-custom-${Date.now().toString(36)}`;
    const newBlock: ShopSectionBlock = {
      id: newId,
      type: 'custom_banner',
      visible: true,
      label: 'Custom Promo Banner',
      title: 'Need instant data before your flight?',
      subtitle: 'Install your eSIM at home over Wi-Fi and switch it on the moment you land.',
      ctaLabel: 'Browse All Plans',
      ctaTarget: 'catalog',
    };
    onChangeBlocks([...blocks, newBlock]);
    setSelectedId(newId);
  };

  const handleDeleteCustomBlock = (id: string) => {
    const next = blocks.filter((b) => b.id !== id);
    onChangeBlocks(next);
    if (selectedId === id && next[0]) {
      setSelectedId(next[0].id);
    }
  };

  const handleResetDefault = () => {
    const defaults = DEFAULT_SHOP_LAYOUT_BLOCKS.map((b) => ({ ...b }));
    onChangeBlocks(defaults);
    setSelectedId(defaults[1]?.id || defaults[0].id);
  };

  return (
    <div className="border border-line rounded-xl lg:rounded-md bg-canvas overflow-hidden">
      <div className="px-4 py-3.5 border-b border-line bg-surface flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            Visual Storefront Page Editor (Drag, Reorder &amp; Edit)
          </h3>
          <p className="text-xs text-ink-muted">
            Drag sections or use the arrows to rearrange your live storefront, hide/show blocks, or click any block to edit its content.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddCustomBanner}
            disabled={blocks.length >= 12}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-accent bg-accent-soft rounded-md hover:opacity-90 disabled:opacity-45"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Section</span>
          </button>
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-ink-secondary bg-canvas border border-line rounded-md hover:bg-surface-muted"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Order</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-line">
        {/* Left: Draggable Section Stack */}
        <div className="lg:col-span-5 p-4 space-y-2 bg-canvas">
          <div className="flex items-center justify-between text-[11px] font-medium text-ink-muted px-1 pb-1">
            <span>Page Order (Top → Bottom)</span>
            <span className="font-mono">
              {blocks.filter((b) => b.visible).length}/{blocks.length} visible
            </span>
          </div>

          <div className="space-y-2">
            {blocks.map((block, index) => {
              const isSelected = selectedBlock?.id === block.id;
              const isDropTarget = dragOverIndex === index && dragIndex !== null && dragIndex !== index;

              return (
                <div
                  key={block.id}
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverIndex !== index) setDragOverIndex(index);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === index) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null && dragIndex !== index) {
                      moveBlock(dragIndex, index);
                    }
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`rounded-lg border p-2.5 flex items-center gap-2 transition-colors ${
                    isDropTarget
                      ? 'border-accent bg-accent-soft ring-1 ring-accent'
                      : isSelected
                        ? 'border-accent bg-surface'
                        : 'border-line bg-surface hover:bg-surface-muted/60'
                  } ${!block.visible ? 'opacity-60' : ''}`}
                >
                  <span
                    className="cursor-grab active:cursor-grabbing text-ink-muted hover:text-ink p-1 shrink-0"
                    title="Drag to reorder"
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>

                  <button
                    type="button"
                    onClick={() => setSelectedId(block.id)}
                    className="flex-1 min-w-0 text-left py-0.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-mono text-ink-muted">
                        {index + 1}.
                      </span>
                      <span className="text-xs font-semibold text-ink truncate">
                        {block.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted truncate">
                      {block.visible ? 'Visible on live shop' : 'Hidden'}
                    </p>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveBlock(index, index - 1)}
                      aria-label={`Move ${block.label} up`}
                      title="Move up"
                      className="p-1.5 min-h-[32px] min-w-[32px] flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-muted rounded disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === blocks.length - 1}
                      onClick={() => moveBlock(index, index + 1)}
                      aria-label={`Move ${block.label} down`}
                      title="Move down"
                      className="p-1.5 min-h-[32px] min-w-[32px] flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-muted rounded disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleBlockVisibility(block.id)}
                      aria-label={block.visible ? `Hide ${block.label}` : `Show ${block.label}`}
                      title={block.visible ? 'Hide section' : 'Show section'}
                      className={`p-1.5 min-h-[32px] min-w-[32px] flex items-center justify-center rounded ${
                        block.visible
                          ? 'text-accent hover:bg-accent-soft'
                          : 'text-ink-muted hover:text-ink hover:bg-surface-muted'
                      }`}
                    >
                      {block.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    {block.type === 'custom_banner' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomBlock(block.id)}
                        aria-label={`Delete ${block.label}`}
                        title="Delete custom section"
                        className="p-1.5 min-h-[32px] min-w-[32px] flex items-center justify-center text-danger hover:bg-danger-bg rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Focused Selected Block Inspector */}
        <div className="lg:col-span-7 p-4 sm:p-5 bg-surface space-y-4">
          {selectedBlock && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-3">
                <div>
                  <p className="text-[11px] font-mono text-accent">
                    Editing Section · {selectedBlock.type}
                  </p>
                  <h4 className="text-sm font-semibold text-ink">{selectedBlock.label}</h4>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {BLOCK_TYPE_DESCRIPTIONS[selectedBlock.type]}
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedBlock.visible}
                    onChange={() => toggleBlockVisibility(selectedBlock.id)}
                    className="h-4 w-4 rounded border-line text-accent"
                  />
                  <span>Visible</span>
                </label>
              </div>

              {selectedBlock.type === 'announcement' && (
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1">
                    Announcement Bar Message
                  </label>
                  <input
                    type="text"
                    value={announcementText}
                    onChange={(e) => onChangeAnnouncementText(e.target.value)}
                    placeholder="No-Payment Sandbox Demo active — instant QR delivery across 7 continents."
                    className="w-full min-h-[42px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                  />
                </div>
              )}

              {selectedBlock.type === 'hero' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Eyebrow Kicker
                    </label>
                    <input
                      type="text"
                      value={heroEyebrow}
                      onChange={(e) => onChangeHeroEyebrow(e.target.value)}
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Primary CTA Button Text
                    </label>
                    <input
                      type="text"
                      value={heroCtaLabel}
                      onChange={(e) => onChangeHeroCtaLabel(e.target.value)}
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Hero Headline
                    </label>
                    <input
                      type="text"
                      value={heroHeadline}
                      onChange={(e) => onChangeHeroHeadline(e.target.value)}
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Hero Tagline / Subcopy
                    </label>
                    <textarea
                      rows={2}
                      value={tagline}
                      onChange={(e) => onChangeTagline(e.target.value)}
                      className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {selectedBlock.type === 'trip_finder' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Question Heading
                    </label>
                    <input
                      type="text"
                      value={selectedBlock.title ?? ''}
                      onChange={(e) => updateSelectedBlock({ title: e.target.value })}
                      placeholder="Where do you travel, where do you stay?"
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Helper Subtitle
                    </label>
                    <input
                      type="text"
                      value={selectedBlock.subtitle ?? ''}
                      onChange={(e) => updateSelectedBlock({ subtitle: e.target.value })}
                      placeholder="Type a city, country, or trip length — we match the exact plan"
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Submit Button Label
                    </label>
                    <input
                      type="text"
                      value={selectedBlock.ctaLabel ?? ''}
                      onChange={(e) => updateSelectedBlock({ ctaLabel: e.target.value })}
                      placeholder="Find My Plan"
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {selectedBlock.type === 'quick_pick' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Quick Pick Heading
                    </label>
                    <input
                      type="text"
                      value={selectedBlock.title ?? ''}
                      onChange={(e) => updateSelectedBlock({ title: e.target.value })}
                      placeholder="How long is your trip?"
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Custom Intro Line (optional)
                    </label>
                    <input
                      type="text"
                      value={selectedBlock.subtitle ?? ''}
                      onChange={(e) => updateSelectedBlock({ subtitle: e.target.value })}
                      placeholder="Leave empty to use dynamic per-duration descriptions"
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {selectedBlock.type === 'catalog' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Optional Catalog Section Heading
                    </label>
                    <input
                      type="text"
                      value={selectedBlock.title ?? ''}
                      onChange={(e) => updateSelectedBlock({ title: e.target.value })}
                      placeholder="e.g. All Regional & Global eSIM Tariffs"
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Optional Catalog Subtitle
                    </label>
                    <input
                      type="text"
                      value={selectedBlock.subtitle ?? ''}
                      onChange={(e) => updateSelectedBlock({ subtitle: e.target.value })}
                      placeholder="e.g. Filter by continent, data volume, or validity."
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {selectedBlock.type === 'highlights' && (
                <div className="space-y-3">
                  {highlights.slice(0, 3).map((item, idx) => (
                    <div
                      key={idx}
                      className="border border-line rounded-md p-3 bg-canvas space-y-2"
                    >
                      <span className="font-mono text-[11px] font-semibold text-accent">
                        0{idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => onChangeHighlight(idx, 'title', e.target.value)}
                        placeholder="Highlight title"
                        className="w-full min-h-[36px] rounded border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
                      />
                      <textarea
                        rows={2}
                        value={item.detail}
                        onChange={(e) => onChangeHighlight(idx, 'detail', e.target.value)}
                        placeholder="Short description"
                        className="w-full rounded border border-line bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}

              {selectedBlock.type === 'custom_banner' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Block Name (shown in editor list)
                    </label>
                    <input
                      type="text"
                      value={selectedBlock.label}
                      onChange={(e) => updateSelectedBlock({ label: e.target.value })}
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Banner Headline
                    </label>
                    <input
                      type="text"
                      value={selectedBlock.title ?? ''}
                      onChange={(e) => updateSelectedBlock({ title: e.target.value })}
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Banner Body Copy
                    </label>
                    <textarea
                      rows={3}
                      value={selectedBlock.subtitle ?? ''}
                      onChange={(e) => updateSelectedBlock({ subtitle: e.target.value })}
                      className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Button Label (optional)
                    </label>
                    <input
                      type="text"
                      value={selectedBlock.ctaLabel ?? ''}
                      onChange={(e) => updateSelectedBlock({ ctaLabel: e.target.value })}
                      placeholder="Browse All Plans"
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Button Action
                    </label>
                    <select
                      value={selectedBlock.ctaTarget || 'catalog'}
                      onChange={(e) =>
                        updateSelectedBlock({ ctaTarget: e.target.value as ShopBlockCtaTarget })
                      }
                      className="w-full min-h-[40px] rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                    >
                      <option value="catalog">Jump to Tariff Catalog</option>
                      <option value="trip_finder">Jump to Trip Finder</option>
                      <option value="quick_pick">Jump to Quick Pick</option>
                      <option value="top_up">Open Firsty Billing Link</option>
                      <option value="none">No Button</option>
                    </select>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
