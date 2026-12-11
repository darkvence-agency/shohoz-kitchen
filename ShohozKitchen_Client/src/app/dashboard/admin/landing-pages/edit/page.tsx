/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

/**
 * The landing page builder (?id= to edit; no id starts a new page).
 *
 * A new page is built one of two ways, picked with two buttons: from one of three
 * templates (ready sections), or freely, WordPress-style: rows of 1-3 columns that
 * elements (heading, text, image, button…) are dragged into from the Elements tab and
 * moved around by dragging them in the preview. Both kinds share everything below.
 *
 * A template page starts from one of three templates. The builder then has the page's sections
 * on the left — reorder by dragging, hide, duplicate, delete, add more — with the design
 * (template, colours, font, corners) and the page settings in their own tabs, and a live
 * preview on the right in an iframe (/lp-preview) at desktop or phone width. Clicking a
 * section in the preview opens it on the left. Nothing reaches customers until Save.
 */
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'react-hot-toast';
import type { IconType } from 'react-icons';
import {
    LuPanelTop, LuTimer, LuCirclePlay, LuListChecks, LuImages, LuType, LuLayoutPanelLeft, LuMessageSquareQuote,
    LuCircleHelp, LuBadgeCheck, LuPhone, LuShoppingCart, LuGripVertical, LuEye, LuEyeOff, LuCopy, LuChevronDown,
    LuMonitor, LuSmartphone, LuPalette, LuLayers, LuSettings2, LuExternalLink, LuTrash2, LuArrowUp, LuArrowDown,
    LuPlus, LuChevronLeft, LuPencil, LuColumns3, LuUndo2, LuLayoutTemplate, LuBlocks, LuMousePointer2,
} from 'react-icons/lu';
import {
    useCreateLandingPageMutation, useGetLandingPageQuery, useUpdateLandingPageMutation, type ILandingPage,
} from '@/redux/api/landingPageApi';
import { useGetProductByIdQuery, useGetProductsQuery } from '@/redux/api/productApi';
import { useGetSiteContentQuery } from '@/redux/api/siteContentApi';
import { resolveContactChannels } from '@/utils/contactLinks';
import { Btn, Card, Field, INPUT, TEXTAREA, Toggle, cx } from '@/components/admin/ui';
import SectionFields, { ColorInput, LayoutIcon } from '@/components/admin/landing/SectionFields';
import ElementFields, { ELEMENT_ICON, ElementPalette } from '@/components/admin/landing/ElementFields';
import type { DropPayload, DropTarget } from '@/components/landing/LandingView';
import TemplatePicker from '@/components/admin/landing/TemplatePicker';
import {
    FONTS, RADII, ROW_LAYOUTS, SECTIONS, elementMeta, freeStarter, freeTheme, layoutOf, makeElement, makeSection, newId, rowData,
    sectionMeta, templateOf, templateTheme,
    type ElementType, type LandingElement, type LandingSection, type LandingTheme, type PageMode, type RowLayout, type SectionType,
    type StarterContext, type TemplateId,
} from '@/components/landing/builder';

const SECTION_ICON: Record<SectionType, IconType> = {
    hero: LuPanelTop, countdown: LuTimer, video: LuCirclePlay, benefits: LuListChecks, gallery: LuImages, text: LuType,
    imageText: LuLayoutPanelLeft, reviews: LuMessageSquareQuote, faq: LuCircleHelp, trust: LuBadgeCheck, call: LuPhone,
    orderForm: LuShoppingCart, row: LuColumns3,
};

type Product = { _id: string; name: string; thumbnail?: string; images?: string[] };

type Draft = {
    title: string; slug: string; status: 'draft' | 'published'; product: string;
    mode: PageMode; template: TemplateId; theme: LandingTheme; sections: LandingSection[];
    metaTitle: string; metaDescription: string;
};

const apiError = (err: unknown) => {
    const d = (err as { data?: { message?: string; errorMessages?: { path?: string; message?: string }[] } })?.data;
    const first = d?.errorMessages?.[0];
    return first?.message ? `${first.path ? `${first.path}: ` : ''}${first.message}` : d?.message;
};

const starter = (p?: Product): StarterContext => ({ productName: p?.name, images: [p?.thumbnail, ...(p?.images || [])].filter((x): x is string => !!x).filter((x, i, a) => a.indexOf(x) === i) });

export default function Page() {
    return <Suspense fallback={null}><LandingPageEditor /></Suspense>;
}

function LandingPageEditor() {
    const id = useSearchParams().get('id') || '';
    const { data, isLoading, isError } = useGetLandingPageQuery(id, { skip: !id });
    if (!id) return <NewPage />;
    if (isLoading) return <div className="p-10 text-center text-gray-400">Loading…</div>;
    if (isError || !data?.data) return <div className="p-10 text-center text-gray-500">This landing page could not be loaded.</div>;
    return <Builder key={data.data._id} page={data.data} />;
}

/* ─── New page: name, product, template ─────────────────── */

function NewPage() {
    const router = useRouter();
    const { data: productsData } = useGetProductsQuery({ limit: 200, sort: 'name', fields: 'name,price,thumbnail,images' });
    const [create, { isLoading }] = useCreateLandingPageMutation();
    const products: Product[] = productsData?.data || [];
    const [title, setTitle] = useState('');
    const [product, setProduct] = useState('');
    const [mode, setMode] = useState<PageMode>('template');
    const [template, setTemplate] = useState<TemplateId>('classic');

    const start = async () => {
        if (!title.trim()) return toast.error('Give the page a name');
        if (!product) return toast.error('Choose the product this page sells');
        const p = products.find((x) => x._id === product);
        try {
            const res = await create(mode === 'free'
                ? { title: title.trim(), slug: '', status: 'draft', product, mode, template: 'story', theme: freeTheme(), sections: freeStarter(starter(p)) }
                : { title: title.trim(), slug: '', status: 'draft', product, mode, template, theme: templateTheme(template), sections: templateOf(template).sections(starter(p)) },
            ).unwrap();
            toast.success('Page created: now make it yours');
            if (res.data?._id) router.replace(`/dashboard/admin/landing-pages/edit?id=${res.data._id}`);
        } catch (err) {
            toast.error(apiError(err) || 'Could not create the page', { duration: 6000 });
        }
    };

    return (
        <div className="mx-auto max-w-4xl">
            <Link href="/dashboard/admin/landing-pages" className="mb-4 inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800">
                <LuChevronLeft size={16} /> Landing pages
            </Link>
            <h1 className="text-[22px] font-semibold tracking-tight text-gray-900">New landing page</h1>
            <p className="mt-1 text-sm text-gray-500">Pick the product and how you want to build the page. Everything can be changed afterwards.</p>

            <div className="mt-6 space-y-5">
                <Card title="1. The page">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Name (only you see it)" required>
                            <input className={INPUT} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Dal cutter — Facebook ad" autoFocus />
                        </Field>
                        <Field label="Product" required>
                            <select className={INPUT} value={product} onChange={(e) => setProduct(e.target.value)}>
                                <option value="">Choose a product…</option>
                                {products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                            </select>
                        </Field>
                    </div>
                </Card>
                <Card title="2. How do you want to build it?">
                    <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="How to build the page">
                        {([
                            ['template', LuLayoutTemplate, 'Template', 'Pick one of three ready designs, then fill in its sections. Quick and always tidy.'],
                            ['free', LuBlocks, 'Build it yourself', 'Like WordPress: drag headings, text, images, buttons and more onto the page, in 1-3 columns.'],
                        ] as const).map(([v, Icon, label, text]) => (
                            <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => setMode(v)}
                                className={cx('flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition', mode === v ? 'border-[var(--color-primary)] bg-[var(--color-primary-lightest)]' : 'border-gray-200 hover:border-gray-300')}>
                                <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', mode === v ? 'bg-[var(--color-primary)] text-white' : 'bg-gray-100 text-gray-600')}><Icon size={22} /></span>
                                <span>
                                    <span className="block text-base font-semibold text-gray-900">{label}</span>
                                    <span className="mt-0.5 block text-sm leading-snug text-gray-500">{text}</span>
                                </span>
                            </button>
                        ))}
                    </div>
                </Card>
                {mode === 'template' ? (
                    <Card title="3. Template" description="The overall look and the starting sections. You can switch later.">
                        <TemplatePicker value={template} onChange={setTemplate} />
                    </Card>
                ) : (
                    <Card title="3. Your page" description="It starts with a banner row (headline, price, button and the product photo), a list of benefits, three promises and the order form. Change, move or delete any of it.">
                        <div className="grid grid-cols-3 gap-2 text-center text-xs text-gray-500 sm:grid-cols-6">
                            {(['heading', 'text', 'image', 'button', 'list', 'video'] as ElementType[]).map((t) => {
                                const Icon = ELEMENT_ICON[t];
                                return <div key={t} className="flex flex-col items-center gap-1 rounded-xl border border-gray-200 py-3"><Icon size={18} className="text-gray-500" />{elementMeta(t).label}</div>;
                            })}
                        </div>
                        <p className="mt-3 text-xs text-gray-500">…and 7 more: price, icon box, badge, countdown, review, space and line.</p>
                    </Card>
                )}
                <div className="flex justify-end">
                    <Btn variant="primary" onClick={start} disabled={isLoading} className="h-11 px-6 text-base">{isLoading ? 'Creating…' : 'Create and customise →'}</Btn>
                </div>
            </div>
        </div>
    );
}

/* ─── Builder ───────────────────────────────────────────── */

type Tab = 'elements' | 'sections' | 'design' | 'settings';

/** The width the desktop preview is drawn at (then scaled to fit the pane). */
const DESKTOP_WIDTH = 1280;

/* Elements inside rows: where one is, and moving it (pure, on a copy of the sections). */
type ElAt = { si: number; ci: number; ei: number };
function findEl(list: LandingSection[], id: string): ElAt | null {
    for (let si = 0; si < list.length; si++) {
        const cols = list[si].type === 'row' ? list[si].data?.columns || [] : [];
        for (let ci = 0; ci < cols.length; ci++) {
            const ei = (cols[ci].elements || []).findIndex((e: LandingElement) => e.id === id);
            if (ei >= 0) return { si, ci, ei };
        }
    }
    return null;
}
const cloneRows = (list: LandingSection[]) => list.map((s) => (s.type === 'row'
    ? { ...s, data: { ...s.data, columns: (s.data.columns || []).map((c: any) => ({ ...c, elements: [...(c.elements || [])] })) } }
    : s));
function removeEl(list: LandingSection[], id: string): [LandingSection[], LandingElement | null, ElAt | null] {
    const at = findEl(list, id);
    if (!at) return [list, null, null];
    const next = cloneRows(list);
    const [el] = next[at.si].data.columns[at.ci].elements.splice(at.ei, 1);
    return [next, el, at];
}
function insertEl(list: LandingSection[], sectionId: string, col: number, index: number, el: LandingElement): LandingSection[] {
    const next = cloneRows(list);
    const s = next.find((x) => x.id === sectionId);
    const column = s?.type === 'row' ? s.data.columns?.[col] : null;
    if (!column) return list;
    column.elements.splice(Math.max(0, Math.min(index, column.elements.length)), 0, el);
    return next;
}
/** Where a new row goes: after the selected section, else just above a trailing order form. */
function newRowIndex(list: LandingSection[], afterId: string) {
    const i = list.findIndex((x) => x.id === afterId);
    if (i >= 0) return i + 1;
    return list.length && list[list.length - 1].type === 'orderForm' ? list.length - 1 : list.length;
}
const copyRow = (s: LandingSection): LandingSection => {
    const data = JSON.parse(JSON.stringify(s.data));
    if (s.type === 'row') data.columns = (data.columns || []).map((c: any) => ({ ...c, id: newId(), elements: (c.elements || []).map((e: LandingElement) => ({ ...e, id: newId() })) }));
    return { ...s, id: newId(), data };
};

function draftOf(p: ILandingPage): Draft {
    return {
        title: p.title || '', slug: p.slug || '', status: p.status || 'draft',
        product: typeof p.product === 'object' ? p.product?._id : p.product,
        mode: p.mode === 'free' ? 'free' : 'template',
        template: p.template || 'classic',
        theme: { ...templateTheme(p.template || 'classic'), ...(p.theme || {}) },
        sections: p.sections || [],
        metaTitle: p.metaTitle || '', metaDescription: p.metaDescription || '',
    };
}

function Builder({ page }: { page: ILandingPage }) {
    const [update, { isLoading: saving }] = useUpdateLandingPageMutation();
    const { data: productsData } = useGetProductsQuery({ limit: 200, sort: 'name', fields: 'name,price,thumbnail,images' });
    const { data: siteContent } = useGetSiteContentQuery({});
    const sitePhone = resolveContactChannels(siteContent?.data).phone;

    const [draft, setDraft] = useState<Draft>(() => draftOf(page));
    const [saved, setSaved] = useState(() => JSON.stringify(draftOf(page)));
    const [liveSlug, setLiveSlug] = useState(page.status === 'published' ? page.slug : '');
    const dirty = JSON.stringify(draft) !== saved;

    const { data: productRes } = useGetProductByIdQuery(draft.product, { skip: !draft.product });
    const products: Product[] = useMemo(() => productsData?.data || [], [productsData]);
    const product: any = useMemo(() => productRes?.data || products.find((p) => p._id === draft.product) || {}, [productRes, products, draft.product]);

    const free = draft.mode === 'free';
    const [tab, setTab] = useState<Tab>(free ? 'elements' : 'sections');
    const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
    const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit');
    const [openId, setOpenId] = useState<string>('');
    const [selEl, setSelEl] = useState<string>('');

    // Undo for drops, moves and deletes (typing has the browser's own undo).
    const history = useRef<LandingSection[][]>([]);
    const [canUndo, setCanUndo] = useState(false);
    const commit = (fn: (s: LandingSection[]) => LandingSection[]) => {
        const next = fn(draft.sections);
        if (next === draft.sections) return;
        history.current = [...history.current.slice(-49), draft.sections];
        setCanUndo(true);
        setDraft((d) => ({ ...d, sections: next }));
    };
    const undo = useCallback(() => {
        const prev = history.current.pop();
        setCanUndo(history.current.length > 0);
        if (!prev) return;
        setDraft((d) => ({ ...d, sections: prev }));
        setSelEl('');
    }, []);

    const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
    const setSections = (fn: (s: LandingSection[]) => LandingSection[]) => setDraft((d) => ({ ...d, sections: fn(d.sections) }));
    const setTheme = (patch: Partial<LandingTheme>) => setDraft((d) => ({ ...d, theme: { ...d.theme, ...patch } }));

    /* Save */
    const save = useCallback(async () => {
        if (!draft.title.trim()) { setTab('settings'); return toast.error('Give the page a name'); }
        if (!draft.product) { setTab('settings'); return toast.error('Choose the product this page sells'); }
        try {
            const res = await update({ id: page._id, data: draft }).unwrap();
            const next = res.data ? { ...draft, slug: res.data.slug, sections: res.data.sections || draft.sections } : draft;
            setDraft(next);
            setSaved(JSON.stringify(next));
            setLiveSlug(next.status === 'published' ? next.slug : '');
            toast.success(next.status === 'published' ? 'Saved — the page is live' : 'Saved as a draft');
        } catch (err) {
            toast.error(apiError(err) || 'Could not save the landing page', { duration: 6000 });
        }
    }, [draft, page._id, update]);

    // Ctrl/Cmd+S saves; leaving with unsaved changes asks first.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!saving) save(); }
            const t = e.target as HTMLElement;
            const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName || '') || t?.isContentEditable;
            if (!typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
        };
        const onLeave = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
        window.addEventListener('keydown', onKey);
        window.addEventListener('beforeunload', onLeave);
        return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onLeave); };
    }, [save, saving, dirty, undo]);

    /* Preview: the iframe asks for the page once it has loaded, and says which section was clicked */
    const frameRef = useRef<HTMLIFrameElement>(null);
    const [frameReady, setFrameReady] = useState(false);
    const listRef = useRef<HTMLDivElement>(null);
    // The message handler is set up once; it reaches the latest page and handlers through this ref.
    const live$ = useRef({
        sections: draft.sections, free,
        onDrop: ((() => { /* set after render */ }) as (t: DropTarget, p: DropPayload) => void),
        removeSelected: () => { /* set after render */ },
        save, undo,
    });
    useEffect(() => {
        const onMessage = (e: MessageEvent) => {
            if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
            const m = e.data || {};
            const cur = live$.current;
            if (m.type === 'lp:ready') setFrameReady(true);
            if (m.type === 'lp:select' && m.id) {
                const id = String(m.id);
                const isRow = cur.sections.find((x) => x.id === id)?.type === 'row';
                if (cur.free && (m.el || isRow)) {
                    // Free pages: an element or a row opens in the Elements tab.
                    setTab('elements');
                    setOpenId(id);
                    setSelEl(m.el ? String(m.el) : '');
                    listRef.current?.scrollTo({ top: 0 });
                    return;
                }
                setSelEl('');
                setTab('sections');
                setOpenId(id);
                setTimeout(() => listRef.current?.querySelector(`[data-row="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
            }
            if (m.type === 'lp:drop' && m.target && m.payload) cur.onDrop(m.target, m.payload);
            if (m.type === 'lp:key') {
                if (m.key === 'save') cur.save();
                if (m.key === 'undo') cur.undo();
                if (m.key === 'delete') cur.removeSelected();
            }
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    // Desktop preview width: below DESKTOP_WIDTH the page is drawn at that width and scaled down.
    const boxRef = useRef<HTMLDivElement>(null);
    const [boxWidth, setBoxWidth] = useState(0);
    useEffect(() => {
        const box = boxRef.current;
        if (!box) return;
        const ro = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
        ro.observe(box);
        return () => ro.disconnect();
    }, []);
    const desktopScale = device === 'desktop' && boxWidth > 0 && boxWidth < DESKTOP_WIDTH ? boxWidth / DESKTOP_WIDTH : 0;

    const previewPage = useMemo(() => ({ ...draft, product }), [draft, product]);
    useEffect(() => {
        if (!frameReady) return;
        frameRef.current?.contentWindow?.postMessage({ type: 'lp:page', page: previewPage, sitePhone, selectedId: selEl ? '' : openId, selectedEl: selEl }, window.location.origin);
    }, [frameReady, previewPage, sitePhone, openId, selEl]);

    const focusInPreview = (id: string, el?: string) => frameRef.current?.contentWindow?.postMessage({ type: 'lp:scroll', id, el }, window.location.origin);

    /* Elements (free pages): drop, add, change, move, duplicate, delete */
    const select = (sectionId: string, elId: string) => { setOpenId(sectionId); setSelEl(elId); setTab('elements'); };
    const onDrop = (target: DropTarget, payload: DropPayload) => {
        const ctx = starter(product);
        const list = draft.sections;
        let next = list;
        let el: LandingElement | null = null;
        let from: ElAt | null = null;
        if (payload.kind === 'new') el = makeElement(payload.type, ctx);
        else [next, el, from] = removeEl(list, payload.id);
        if (!el) return;
        const placed = el;
        if ('newRow' in target) {
            const row = makeSection('row', ctx, rowData('1', [[placed]]));
            commit(() => [...next, row]);
            select(row.id, placed.id);
            return;
        }
        let index = target.index;
        // Moving down within the same column: taking it out first shifts the gap up by one.
        if (from && list[from.si].id === target.section && from.ci === target.col && from.ei < index) index -= 1;
        commit(() => insertEl(next, target.section, target.col, index, placed));
        select(target.section, placed.id);
    };
    const addElement = (type: ElementType) => {
        const el = makeElement(type, starter(product));
        const at = selEl ? findEl(draft.sections, selEl) : null;
        const openRow = draft.sections.find((x) => x.id === openId && x.type === 'row');
        let rowId: string;
        if (at) {
            rowId = draft.sections[at.si].id;
            commit((list) => insertEl(list, rowId, at.ci, at.ei + 1, el));
        } else if (openRow) {
            rowId = openRow.id;
            commit((list) => insertEl(list, rowId, 0, (openRow.data.columns?.[0]?.elements || []).length, el));
        } else {
            const row = makeSection('row', starter(product), rowData('1', [[el]]));
            rowId = row.id;
            commit((list) => { const next = [...list]; next.splice(newRowIndex(list, openId), 0, row); return next; });
        }
        select(rowId, el.id);
        setTimeout(() => focusInPreview(rowId, el.id), 150);
    };
    const addRow = (layout: RowLayout) => {
        const row = makeSection('row', starter(product), rowData(layout));
        commit((list) => { const next = [...list]; next.splice(newRowIndex(list, openId), 0, row); return next; });
        select(row.id, '');
        setTimeout(() => focusInPreview(row.id), 150);
    };
    const changeElement = (el: LandingElement) => setSections((list) => {
        const at = findEl(list, el.id);
        if (!at) return list;
        const next = cloneRows(list);
        next[at.si].data.columns[at.ci].elements[at.ei] = el;
        return next;
    });
    const moveElement = (id: string, by: number) => commit((list) => {
        const at = findEl(list, id);
        if (!at) return list;
        const j = at.ei + by;
        if (j < 0 || j >= list[at.si].data.columns[at.ci].elements.length) return list;
        const next = cloneRows(list);
        const arr = next[at.si].data.columns[at.ci].elements;
        [arr[at.ei], arr[j]] = [arr[j], arr[at.ei]];
        return next;
    });
    const duplicateElement = (id: string) => {
        const at = findEl(draft.sections, id);
        if (!at) return;
        const src: LandingElement = draft.sections[at.si].data.columns[at.ci].elements[at.ei];
        const copy = { ...src, id: newId(), data: JSON.parse(JSON.stringify(src.data)) };
        commit((list) => insertEl(list, list[at.si].id, at.ci, at.ei + 1, copy));
        setSelEl(copy.id);
    };
    const deleteElement = (id: string) => { commit((list) => removeEl(list, id)[0]); setSelEl(''); };
    const rowOp = (op: 'up' | 'down' | 'duplicate' | 'delete') => {
        const i = draft.sections.findIndex((x) => x.id === openId);
        if (i < 0) return;
        if (op === 'delete') { commit((list) => list.filter((x) => x.id !== openId)); setOpenId(''); return; }
        if (op === 'duplicate') {
            const copy = copyRow(draft.sections[i]);
            commit((list) => { const next = [...list]; next.splice(i + 1, 0, copy); return next; });
            select(copy.id, '');
            return;
        }
        const j = i + (op === 'up' ? -1 : 1);
        if (j < 0 || j >= draft.sections.length) return;
        commit((list) => { const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; return next; });
        setTimeout(() => focusInPreview(openId), 80);
    };
    const removeSelected = () => {
        if (selEl) deleteElement(selEl);
        else if (free && draft.sections.find((x) => x.id === openId)?.type === 'row' && window.confirm('Delete this row and everything in it?')) rowOp('delete');
    };
    useEffect(() => { live$.current = { sections: draft.sections, free, onDrop, removeSelected, save, undo }; });
    const toggleOpen = (id: string) => {
        const next = openId === id ? '' : id;
        setOpenId(next);
        if (next) focusInPreview(next);
    };

    /* Template */
    const applyTemplate = (id: TemplateId) => {
        if (id === draft.template) return;
        setDraft((d) => ({ ...d, template: id, theme: { ...templateTheme(id), stickyButton: d.theme.stickyButton, showHeader: d.theme.showHeader } }));
        toast.success(`${templateOf(id).label} look applied. Your sections are kept.`);
    };
    const resetSections = () => {
        if (!window.confirm(`Replace all sections with the ${templateOf(draft.template).label} template's starting sections? What you wrote in them will be lost (until you leave without saving).`)) return;
        set('sections', templateOf(draft.template).sections(starter(product)));
        setOpenId('');
    };

    const live = liveSlug ? `/lp/${liveSlug}` : '';

    return (
        <div className="-mx-4 -my-6 flex h-[calc(100dvh-56px)] flex-col sm:-mx-6 lg:-mx-8">
            {/* Top bar */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-gray-200 bg-white px-4 py-2.5 sm:px-5">
                <Link href="/dashboard/admin/landing-pages" aria-label="Back to landing pages" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"><LuChevronLeft size={18} /></Link>
                <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-gray-900">{draft.title || 'Untitled page'}</p>
                    <p className="truncate text-xs text-gray-500">
                        /lp/{draft.slug} · {dirty ? <span className="font-medium text-amber-600">Unsaved changes</span> : 'All changes saved'}
                    </p>
                </div>

                <div className="order-last flex w-full rounded-xl bg-gray-100 p-1 lg:hidden">
                    {(['edit', 'preview'] as const).map((v) => (
                        <button key={v} type="button" onClick={() => setMobileView(v)}
                            className={cx('flex-1 rounded-lg py-1.5 text-sm font-medium', mobileView === v ? 'bg-white shadow-sm' : 'text-gray-500')}>
                            {v === 'edit' ? 'Edit' : 'Preview'}
                        </button>
                    ))}
                </div>

                <div className="hidden rounded-xl bg-gray-100 p-1 lg:flex" role="group" aria-label="Preview width">
                    {([['desktop', LuMonitor, 'Desktop'], ['mobile', LuSmartphone, 'Phone']] as const).map(([v, Icon, label]) => (
                        <button key={v} type="button" onClick={() => setDevice(v)} aria-pressed={device === v} title={label}
                            className={cx('rounded-lg px-2.5 py-1.5', device === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800')}>
                            <Icon size={16} />
                        </button>
                    ))}
                </div>
                <button type="button" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo"
                    className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800 disabled:opacity-30"><LuUndo2 size={17} /></button>
                <label className="flex cursor-pointer items-center gap-2 rounded-full border border-gray-200 px-3 py-1.5 text-sm">
                    <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={draft.status === 'published'} onChange={(e) => set('status', e.target.checked ? 'published' : 'draft')} />
                    <span className={draft.status === 'published' ? 'font-semibold text-emerald-700' : 'text-gray-600'}>{draft.status === 'published' ? 'Live' : 'Draft'}</span>
                </label>
                {live && (
                    <a href={live} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-800 hover:bg-gray-50">
                        <LuExternalLink size={15} /> Open
                    </a>
                )}
                <Btn variant="primary" onClick={save} disabled={saving || !dirty}>{saving ? 'Saving…' : 'Save'}</Btn>
            </div>

            <div className="flex min-h-0 flex-1">
                {/* Left: sections, design, settings */}
                <aside className={cx('min-h-0 w-full shrink-0 flex-col border-r border-gray-200 bg-white lg:flex lg:w-[420px]', mobileView === 'edit' ? 'flex' : 'hidden')}>
                    <div role="tablist" className="flex border-b border-gray-200 px-2">
                        {((free
                            ? [['elements', LuMousePointer2, 'Elements'], ['sections', LuLayers, 'Layers'], ['design', LuPalette, 'Design'], ['settings', LuSettings2, 'Settings']]
                            : [['sections', LuLayers, 'Sections'], ['design', LuPalette, 'Design'], ['settings', LuSettings2, 'Settings']]) as [Tab, IconType, string][]).map(([v, Icon, label]) => (
                            <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)}
                                className={cx('-mb-px inline-flex flex-1 items-center justify-center gap-1.5 border-b-2 py-3 text-sm font-medium',
                                    tab === v ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-transparent text-gray-500 hover:text-gray-800')}>
                                <Icon size={15} /> {label}
                            </button>
                        ))}
                    </div>
                    <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-4">
                        {tab === 'elements' && (
                            <ElementsTab sections={draft.sections} openId={openId} selEl={selEl} productName={product.name || ''}
                                onBack={() => { if (selEl) setSelEl(''); else setOpenId(''); }}
                                onAdd={addElement} onAddRow={addRow} onChangeElement={changeElement} onMoveElement={moveElement}
                                onDuplicateElement={duplicateElement} onDeleteElement={deleteElement}
                                onChangeSection={(sec) => setSections((list) => list.map((x) => (x.id === sec.id ? sec : x)))}
                                onRowOp={rowOp} />
                        )}
                        {tab === 'sections' && (
                            <SectionList allowRows={free} sections={draft.sections} setSections={setSections} openId={openId} toggleOpen={toggleOpen}
                                setOpenId={(id) => { setOpenId(id); focusInPreview(id); }} productName={product.name || ''} starterCtx={starter(product)} />
                        )}
                        {tab === 'design' && (
                            <DesignPanel free={free} draft={draft} applyTemplate={applyTemplate} resetSections={resetSections} setTheme={setTheme} />
                        )}
                        {tab === 'settings' && (
                            <SettingsPanel draft={draft} set={set} products={products} />
                        )}
                    </div>
                </aside>

                {/* Right: live preview */}
                <div className={cx('min-h-0 flex-1 flex-col items-center overflow-hidden bg-[#e9ebef] lg:flex', mobileView === 'preview' ? 'flex' : 'hidden')}>
                    <div className={cx('flex h-full w-full justify-center', device === 'mobile' ? 'py-5' : 'p-0 lg:p-4')}>
                        <div ref={boxRef} className={cx('relative h-full overflow-hidden bg-white transition-all duration-300',
                            device === 'mobile' ? 'w-[390px] max-w-full rounded-[2.2rem] border-[10px] border-gray-900 shadow-2xl' : 'w-full rounded-none shadow-sm lg:rounded-xl')}>
                            {/* Desktop: drawn at a real computer width and shrunk to fit, so columns sit side by side as customers see them. */}
                            <iframe ref={frameRef} src="/lp-preview" title="Landing page preview"
                                className={desktopScale ? 'absolute left-0 top-0 origin-top-left' : 'h-full w-full'}
                                style={desktopScale ? { width: DESKTOP_WIDTH, height: `${100 / desktopScale}%`, transform: `scale(${desktopScale})` } : undefined} />
                            {!draft.product && <div className="absolute inset-0 flex items-center justify-center bg-white/80 text-sm text-gray-500">Choose a product in Settings to preview the page.</div>}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

/* ─── Sections tab ──────────────────────────────────────── */

function summaryOf(s: LandingSection, productName: string): string {
    const d = s.data || {};
    switch (s.type) {
        case 'hero': return d.headline || productName || '';
        case 'countdown': return d.endsAt ? `Ends ${new Date(d.endsAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'No end time';
        case 'video': return d.url ? d.url.replace(/^https?:\/\/(www\.)?/, '') : 'No link yet';
        case 'gallery': return `${(d.images || []).length} photos`;
        case 'benefits': case 'reviews': case 'faq': case 'trust': {
            const n = (d.items || []).filter((x: any) => (typeof x === 'string' ? x.trim() : x && Object.values(x).some((v) => typeof v === 'string' && v.trim()))).length;
            return d.heading ? `${d.heading} · ${n}` : `${n} items`;
        }
        case 'row': {
            const n = (d.columns || []).reduce((t: number, c: any) => t + (c.elements?.length || 0), 0);
            return `${layoutOf(d.layout).label} · ${n} element${n === 1 ? '' : 's'}`;
        }
        default: return d.heading || d.body || '';
    }
}

function SectionList({ allowRows, sections, setSections, openId, toggleOpen, setOpenId, productName, starterCtx }: {
    /** Free pages: Columns rows can be added here too. */
    allowRows: boolean;
    sections: LandingSection[];
    setSections: (fn: (s: LandingSection[]) => LandingSection[]) => void;
    openId: string;
    toggleOpen: (id: string) => void;
    setOpenId: (id: string) => void;
    productName: string;
    starterCtx: StarterContext;
}) {
    const [dragId, setDragId] = useState('');
    const [overId, setOverId] = useState('');
    const [handleId, setHandleId] = useState('');
    const [adding, setAdding] = useState(false);

    const update = (s: LandingSection) => setSections((list) => list.map((x) => (x.id === s.id ? s : x)));
    const move = (id: string, by: number) => setSections((list) => {
        const i = list.findIndex((x) => x.id === id);
        const j = i + by;
        if (i < 0 || j < 0 || j >= list.length) return list;
        const next = [...list];
        [next[i], next[j]] = [next[j], next[i]];
        return next;
    });
    const moveTo = (fromId: string, toId: string) => setSections((list) => {
        const from = list.findIndex((x) => x.id === fromId);
        const to = list.findIndex((x) => x.id === toId);
        if (from < 0 || to < 0 || from === to) return list;
        const next = [...list];
        const [x] = next.splice(from, 1);
        next.splice(to, 0, x);
        return next;
    });
    const duplicate = (s: LandingSection) => {
        const copy = { ...s, id: newId(), data: JSON.parse(JSON.stringify(s.data)) };
        setSections((list) => { const i = list.findIndex((x) => x.id === s.id); const next = [...list]; next.splice(i + 1, 0, copy); return next; });
        setOpenId(copy.id);
    };
    const remove = (s: LandingSection) => {
        if (!window.confirm(`Delete the ${sectionMeta(s.type).label} section?`)) return;
        setSections((list) => list.filter((x) => x.id !== s.id));
    };
    const add = (type: SectionType) => {
        const s = makeSection(type, starterCtx);
        // New sections go under the one being edited, else just above the order form's end of the page.
        setSections((list) => {
            const i = list.findIndex((x) => x.id === openId);
            const next = [...list];
            next.splice(i >= 0 ? i + 1 : list.length, 0, s);
            return next;
        });
        setAdding(false);
        setOpenId(s.id);
    };

    const present = new Set(sections.map((s) => s.type));

    return (
        <div>
            <p className="mb-3 text-xs text-gray-500">Drag <LuGripVertical className="inline" size={12} /> to reorder. Click a section here or in the preview to edit it.</p>
            <div className="space-y-2">
                {sections.map((s, i) => {
                    const meta = sectionMeta(s.type);
                    const Icon = SECTION_ICON[s.type] || LuPanelTop;
                    const open = openId === s.id;
                    const form = s.type === 'orderForm';
                    return (
                        <div key={s.id} data-row={s.id}
                            draggable={handleId === s.id}
                            onDragStart={(e) => { setDragId(s.id); e.dataTransfer.effectAllowed = 'move'; }}
                            onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverId(s.id); } }}
                            onDragLeave={() => setOverId((o) => (o === s.id ? '' : o))}
                            onDrop={(e) => { e.preventDefault(); if (dragId) moveTo(dragId, s.id); setDragId(''); setOverId(''); setHandleId(''); }}
                            onDragEnd={() => { setDragId(''); setOverId(''); setHandleId(''); }}
                            className={cx('scroll-mt-2 rounded-2xl border bg-white transition',
                                open ? 'border-[var(--color-primary)] shadow-md' : 'border-gray-200 hover:border-gray-300',
                                dragId === s.id && 'opacity-40',
                                overId === s.id && dragId !== s.id && 'ring-2 ring-sky-400',
                                s.hidden && 'bg-gray-50')}>
                            <div className="flex items-center gap-1.5 py-2 pl-1.5 pr-2">
                                <span aria-label="Drag to reorder" onMouseDown={() => setHandleId(s.id)} onMouseUp={() => setHandleId('')} onTouchStart={() => setHandleId(s.id)}
                                    className="cursor-grab rounded-md p-1 text-gray-300 hover:bg-gray-100 hover:text-gray-600 active:cursor-grabbing"><LuGripVertical size={16} /></span>
                                <button type="button" onClick={() => toggleOpen(s.id)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                                    <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', form ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600', s.hidden && 'opacity-50')}><Icon size={16} /></span>
                                    <span className={cx('min-w-0', s.hidden && 'opacity-50')}>
                                        <span className="block text-sm font-semibold text-gray-900">{meta.label}{s.hidden && <span className="ml-1.5 text-xs font-normal text-gray-500">(hidden)</span>}</span>
                                        <span className="block truncate text-xs text-gray-500">{summaryOf(s, productName) || meta.hint}</span>
                                    </span>
                                </button>
                                {!form && (
                                    <button type="button" onClick={() => update({ ...s, hidden: !s.hidden })} title={s.hidden ? 'Show' : 'Hide'} aria-label={s.hidden ? 'Show section' : 'Hide section'}
                                        className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700">{s.hidden ? <LuEyeOff size={16} /> : <LuEye size={16} />}</button>
                                )}
                                <button type="button" onClick={() => toggleOpen(s.id)} aria-label={open ? 'Close' : 'Edit'} className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                                    {open ? <LuChevronDown size={16} className="rotate-180" /> : <LuPencil size={15} />}
                                </button>
                            </div>
                            {open && (
                                <div className="border-t border-gray-100 px-4 pb-4 pt-4">
                                    <SectionFields section={s} onChange={update} productName={productName} />
                                    <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-gray-100 pt-3">
                                        <button type="button" disabled={i === 0} onClick={() => move(s.id, -1)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-40"><LuArrowUp size={14} /> Up</button>
                                        <button type="button" disabled={i === sections.length - 1} onClick={() => move(s.id, 1)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-40"><LuArrowDown size={14} /> Down</button>
                                        {meta.repeatable && <button type="button" onClick={() => duplicate(s)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100"><LuCopy size={14} /> Duplicate</button>}
                                        {!form && <button type="button" onClick={() => remove(s)} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"><LuTrash2 size={14} /> Delete</button>}
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            <div className="mt-3">
                {adding ? (
                    <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3">
                        <div className="mb-2 flex items-center justify-between">
                            <p className="text-sm font-semibold text-gray-800">Add a section</p>
                            <button type="button" onClick={() => setAdding(false)} className="text-xs text-gray-500 hover:text-gray-800">Cancel</button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            {SECTIONS.filter((m) => (m.repeatable || !present.has(m.type)) && (allowRows || m.type !== 'row')).map((m) => {
                                const Icon = SECTION_ICON[m.type];
                                return (
                                    <button key={m.type} type="button" onClick={() => add(m.type)}
                                        className="flex items-start gap-2 rounded-xl border border-gray-200 bg-white p-2.5 text-left hover:border-[var(--color-primary)] hover:shadow-sm">
                                        <Icon size={16} className="mt-0.5 shrink-0 text-gray-500" />
                                        <span><span className="block text-sm font-medium text-gray-900">{m.label}</span><span className="block text-[11px] leading-snug text-gray-500">{m.hint}</span></span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ) : (
                    <button type="button" onClick={() => setAdding(true)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-gray-300 py-3 text-sm font-semibold text-gray-600 hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]">
                        <LuPlus size={16} /> Add section
                    </button>
                )}
            </div>
        </div>
    );
}

/* ─── Design tab ────────────────────────────────────────── */

function DesignPanel({ free, draft, applyTemplate, resetSections, setTheme }: {
    free: boolean;
    draft: Draft; applyTemplate: (id: TemplateId) => void; resetSections: () => void; setTheme: (patch: Partial<LandingTheme>) => void;
}) {
    const tpl = templateOf(draft.template);
    const t = draft.theme;
    const fontsHref = `https://fonts.googleapis.com/css2?${FONTS.filter((f) => f.id !== 'poppins').map((f) => `family=${f.css}`).join('&')}&display=swap`;
    // Free pages have no template look: empty colours follow the shop, on white.
    const hint = (c: string) => `Empty = ${(free ? '' : c) || 'the shop colour'}`;
    return (
        <div className="space-y-6">
            <link rel="stylesheet" href={fontsHref} precedence="default" />
            <section hidden={free}>
                <h3 className="mb-1 text-sm font-semibold text-gray-900">Template</h3>
                <p className="mb-3 text-xs text-gray-500">Changes the look. Your sections and text stay as they are.</p>
                <TemplatePicker compact value={draft.template} onChange={applyTemplate} />
                <button type="button" onClick={resetSections} className="mt-2 text-xs font-medium text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline">
                    Start over with the {tpl.label} sections
                </button>
            </section>

            <section className="space-y-4">
                <h3 className="text-sm font-semibold text-gray-900">Colours</h3>
                <Field label="Main colour" hint={hint(tpl.defaults.primary)}><ColorInput value={t.primary} onChange={(primary) => setTheme({ primary })} /></Field>
                <Field label="Button colour" hint={hint(tpl.defaults.accent || 'the main colour')}><ColorInput value={t.accent} onChange={(accent) => setTheme({ accent })} /></Field>
                <Field label="Page background" hint={free ? 'Empty = white' : hint(tpl.defaults.background)}><ColorInput value={t.background} onChange={(background) => setTheme({ background })} /></Field>
            </section>

            <section>
                <h3 className="mb-2 text-sm font-semibold text-gray-900">Font</h3>
                <div className="grid grid-cols-1 gap-2">
                    {FONTS.map((f) => (
                        <button key={f.id} type="button" onClick={() => setTheme({ font: f.id })}
                            className={cx('flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition', t.font === f.id ? 'border-[var(--color-primary)] bg-[var(--color-primary-lightest)]' : 'border-gray-200 hover:border-gray-300')}>
                            <span className="lp-font text-lg" style={{ '--lp-font': f.family } as React.CSSProperties}>আজকের অফার · Offer</span>
                            <span className="text-xs text-gray-500">{f.label}</span>
                        </button>
                    ))}
                </div>
            </section>

            <section>
                <h3 className="mb-2 text-sm font-semibold text-gray-900">Corners</h3>
                <div className="grid grid-cols-3 gap-2">
                    {RADII.map((r) => (
                        <button key={r.id} type="button" onClick={() => setTheme({ radius: r.id })}
                            className={cx('flex flex-col items-center gap-1.5 rounded-xl border py-3 text-xs font-medium', t.radius === r.id ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-gray-200 text-gray-600 hover:border-gray-300')}>
                            <span className="h-7 w-10 border-2 border-current" style={{ borderRadius: r.button }} />
                            {r.label}
                        </button>
                    ))}
                </div>
            </section>

            <section className="space-y-3">
                <Toggle label={<span><span className="font-medium text-gray-800">Logo bar at the top</span><span className="block text-xs text-gray-500">Your logo, with an order button on wide screens.</span></span>}
                    checked={t.showHeader !== false} onChange={(showHeader) => setTheme({ showHeader })} />
                <Toggle label={<span><span className="font-medium text-gray-800">Order button pinned on phones</span><span className="block text-xs text-gray-500">A bar at the bottom of the screen that jumps to the order form.</span></span>}
                    checked={t.stickyButton !== false} onChange={(stickyButton) => setTheme({ stickyButton })} />
            </section>
        </div>
    );
}

/* ─── Settings tab ──────────────────────────────────────── */

function SettingsPanel({ draft, set, products }: { draft: Draft; set: <K extends keyof Draft>(key: K, value: Draft[K]) => void; products: Product[] }) {
    return (
        <div className="space-y-4">
            <Field label="Name (only you see it)" required>
                <input className={INPUT} value={draft.title} maxLength={120} onChange={(e) => set('title', e.target.value)} />
            </Field>
            <Field label="Product" required hint="The product the order form sells. Its price, stock and sizes/colours come from the shop.">
                <select className={INPUT} value={draft.product} onChange={(e) => set('product', e.target.value)}>
                    <option value="">Choose a product…</option>
                    {products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                </select>
            </Field>
            <Field label="Link" hint="Only small letters, numbers and dashes. Changing it breaks links already shared.">
                <div className="flex items-center rounded-xl border border-gray-200 bg-white focus-within:border-[var(--color-primary)]">
                    <span className="pl-3 text-sm text-gray-400">/lp/</span>
                    <input className="h-10 min-w-0 flex-1 rounded-xl bg-transparent px-1 text-sm outline-none" value={draft.slug} maxLength={100} onChange={(e) => set('slug', e.target.value)} />
                </div>
            </Field>
            <Toggle label={<span className="font-medium text-gray-800">Live (anyone with the link can see it)</span>} checked={draft.status === 'published'} onChange={(v) => set('status', v ? 'published' : 'draft')} />
            <div className="border-t border-gray-100 pt-4">
                <h3 className="mb-3 text-sm font-semibold text-gray-900">When shared on Facebook / WhatsApp</h3>
                <div className="space-y-4">
                    <Field label="Title" hint="Empty = the banner headline"><input className={INPUT} value={draft.metaTitle} maxLength={120} onChange={(e) => set('metaTitle', e.target.value)} /></Field>
                    <Field label="Description"><textarea className={TEXTAREA} rows={3} value={draft.metaDescription} maxLength={300} onChange={(e) => set('metaDescription', e.target.value)} /></Field>
                </div>
            </div>
        </div>
    );
}

/* ─── Elements tab (free pages) ─────────────────────────── */

function ElementsTab({ sections, openId, selEl, productName, onBack, onAdd, onAddRow, onChangeElement, onMoveElement, onDuplicateElement, onDeleteElement, onChangeSection, onRowOp }: {
    sections: LandingSection[]; openId: string; selEl: string; productName: string;
    onBack: () => void;
    onAdd: (type: ElementType) => void;
    onAddRow: (layout: RowLayout) => void;
    onChangeElement: (el: LandingElement) => void;
    onMoveElement: (id: string, by: number) => void;
    onDuplicateElement: (id: string) => void;
    onDeleteElement: (id: string) => void;
    onChangeSection: (s: LandingSection) => void;
    onRowOp: (op: 'up' | 'down' | 'duplicate' | 'delete') => void;
}) {
    const at = selEl ? findEl(sections, selEl) : null;
    const el: LandingElement | null = at ? sections[at.si].data.columns[at.ci].elements[at.ei] : null;
    const row = !el ? sections.find((x) => x.id === openId && x.type === 'row') : undefined;
    const tool = 'inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-40';
    const del = 'ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50';
    const back = (label: string) => (
        <button type="button" onClick={onBack} className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-800">
            <LuChevronLeft size={14} /> {label}
        </button>
    );
    const title = (Icon: IconType, name: string, hint: string) => (
        <div className="mb-4 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-600"><Icon size={18} /></span>
            <div><p className="text-sm font-semibold text-gray-900">{name}</p><p className="text-xs text-gray-500">{hint}</p></div>
        </div>
    );

    if (el && at) {
        const count = sections[at.si].data.columns[at.ci].elements.length;
        return (
            <div>
                {back('Row')}
                {title(ELEMENT_ICON[el.type], elementMeta(el.type).label, 'Drag it in the preview to move it')}
                <ElementFields key={el.id} el={el} onChange={onChangeElement} />
                <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-gray-100 pt-3">
                    <button type="button" disabled={at.ei === 0} onClick={() => onMoveElement(el.id, -1)} className={tool}><LuArrowUp size={14} /> Up</button>
                    <button type="button" disabled={at.ei === count - 1} onClick={() => onMoveElement(el.id, 1)} className={tool}><LuArrowDown size={14} /> Down</button>
                    <button type="button" onClick={() => onDuplicateElement(el.id)} className={tool}><LuCopy size={14} /> Duplicate</button>
                    <button type="button" onClick={() => onDeleteElement(el.id)} className={del}><LuTrash2 size={14} /> Delete</button>
                </div>
            </div>
        );
    }

    if (row) {
        const i = sections.findIndex((x) => x.id === row.id);
        return (
            <div>
                {back('All elements')}
                {title(LuColumns3, 'Row', 'Click an element in it to edit that element')}
                <SectionFields section={row} onChange={onChangeSection} productName={productName} />
                <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-gray-100 pt-3">
                    <button type="button" disabled={i === 0} onClick={() => onRowOp('up')} className={tool}><LuArrowUp size={14} /> Up</button>
                    <button type="button" disabled={i === sections.length - 1} onClick={() => onRowOp('down')} className={tool}><LuArrowDown size={14} /> Down</button>
                    <button type="button" onClick={() => onRowOp('duplicate')} className={tool}><LuCopy size={14} /> Duplicate</button>
                    <button type="button" onClick={() => { if (window.confirm('Delete this row and everything in it?')) onRowOp('delete'); }} className={del}><LuTrash2 size={14} /> Delete row</button>
                </div>
                <div className="mt-6 border-t border-gray-100 pt-4">
                    <h3 className="text-sm font-semibold text-gray-900">Add to this row</h3>
                    <p className="mb-3 mt-0.5 text-xs text-gray-500">Click to add to the first column, or drag into any column in the preview.</p>
                    <ElementPalette onAdd={onAdd} />
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <section>
                <h3 className="text-sm font-semibold text-gray-900">Elements</h3>
                <p className="mb-3 mt-0.5 text-xs text-gray-500">Drag one onto the page on the right, or click it to add it. Click anything on the page to change it.</p>
                <ElementPalette onAdd={onAdd} />
            </section>
            <section>
                <h3 className="text-sm font-semibold text-gray-900">New row</h3>
                <p className="mb-3 mt-0.5 text-xs text-gray-500">An empty row with columns to drop elements into.</p>
                <div className="grid grid-cols-5 gap-1.5">
                    {ROW_LAYOUTS.map((l) => (
                        <button key={l.id} type="button" title={l.label} aria-label={`Add a row: ${l.label}`} onClick={() => onAddRow(l.id)}
                            className="flex items-center justify-center rounded-xl border border-gray-200 py-3 hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-lightest)]">
                            <LayoutIcon parts={l.parts} />
                        </button>
                    ))}
                </div>
            </section>
            <p className="rounded-xl bg-gray-50 px-3 py-2.5 text-xs leading-relaxed text-gray-500">
                Ready-made sections (reviews, questions, gallery…) are in <b>Layers → Add section</b>. Ctrl+Z undoes a drop, move or delete; the Delete key removes the selected element.
            </p>
        </div>
    );
}
