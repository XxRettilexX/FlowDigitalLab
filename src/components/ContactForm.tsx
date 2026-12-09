'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { BUDGETS, PROJECT_TYPES, contactSchema } from '@/lib/contact-schema';
import { CONTACT_EMAIL } from '@/lib/seo';

type Field = 'name' | 'email' | 'company' | 'projectType' | 'budget' | 'message' | 'privacy';
type Status = 'idle' | 'sending' | 'success' | 'error' | 'rateLimited';

const EMPTY = { name: '', email: '', company: '', projectType: '', budget: '', message: '', privacy: false, website: '' };

/**
 * Contact form. Validation runs on the client with the same zod schema the
 * API uses. Anti-spam: hidden honeypot (`website`) and a fill-time stamp.
 */
export default function ContactForm() {
    const t = useTranslations('contactPage.form');
    const [values, setValues] = useState(EMPTY);
    const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
    const [status, setStatus] = useState<Status>('idle');
    const startedAt = useRef(0);
    const formRef = useRef<HTMLFormElement>(null);

    useEffect(() => {
        startedAt.current = Date.now();
    }, []);

    const set = <K extends keyof typeof EMPTY>(key: K, value: (typeof EMPTY)[K]) => {
        setValues((v) => ({ ...v, [key]: value }));
        if (errors[key as Field]) setErrors((e) => ({ ...e, [key]: undefined }));
    };

    const onSubmit = async (event: FormEvent) => {
        event.preventDefault();
        if (status === 'sending') return;

        const parsed = contactSchema.safeParse({ ...values, company: values.company || undefined, budget: values.budget || undefined });
        if (!parsed.success) {
            const next: Partial<Record<Field, string>> = {};
            for (const issue of parsed.error.issues) {
                const key = issue.path[0] as Field;
                if (!next[key]) next[key] = issue.message;
            }
            setErrors(next);
            setStatus('idle');
            const first = (Object.keys(next)[0] ?? '') as Field;
            formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
            return;
        }

        setErrors({});
        setStatus('sending');
        try {
            const res = await fetch('/api/contact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...parsed.data, website: values.website, startedAt: startedAt.current }),
            });
            if (res.ok) {
                setStatus('success');
                setValues(EMPTY);
                startedAt.current = Date.now();
            } else {
                setStatus(res.status === 429 ? 'rateLimited' : 'error');
            }
        } catch {
            setStatus('error');
        }
    };

    const err = (f: Field) => (errors[f] ? t(`validation.${errors[f]}`) : undefined);
    const describe = (f: Field) => (errors[f] ? `${f}-error` : undefined);
    const optional = <span className="field-optional">{t('optional')}</span>;

    return (
        <form ref={formRef} className="form" onSubmit={onSubmit} noValidate>
            <div className="field">
                <label htmlFor="name">{t('nameLabel')}</label>
                <input id="name" name="name" type="text" autoComplete="name" value={values.name}
                    onChange={(e) => set('name', e.target.value)} aria-invalid={!!errors.name} aria-describedby={describe('name')} required />
                {errors.name && <p id="name-error" className="field-error" role="alert">{err('name')}</p>}
            </div>

            <div className="field">
                <label htmlFor="email">{t('emailLabel')}</label>
                <input id="email" name="email" type="email" autoComplete="email" inputMode="email" value={values.email}
                    onChange={(e) => set('email', e.target.value)} aria-invalid={!!errors.email} aria-describedby={describe('email')} required />
                {errors.email && <p id="email-error" className="field-error" role="alert">{err('email')}</p>}
            </div>

            <div className="field">
                <label htmlFor="company">{t('companyLabel')} {optional}</label>
                <input id="company" name="company" type="text" autoComplete="organization" value={values.company}
                    onChange={(e) => set('company', e.target.value)} />
            </div>

            <div className="field-row">
                <div className="field">
                    <label htmlFor="projectType">{t('typeLabel')}</label>
                    <select id="projectType" name="projectType" value={values.projectType}
                        onChange={(e) => set('projectType', e.target.value)} aria-invalid={!!errors.projectType} aria-describedby={describe('projectType')} required>
                        <option value="">{t('typePlaceholder')}</option>
                        {PROJECT_TYPES.map((k) => <option key={k} value={k}>{t(`types.${k}`)}</option>)}
                    </select>
                    {errors.projectType && <p id="projectType-error" className="field-error" role="alert">{err('projectType')}</p>}
                </div>
                <div className="field">
                    <label htmlFor="budget">{t('budgetLabel')} {optional}</label>
                    <select id="budget" name="budget" value={values.budget} onChange={(e) => set('budget', e.target.value)}>
                        <option value="">{t('budgetPlaceholder')}</option>
                        {BUDGETS.map((k) => <option key={k} value={k}>{t(`budgets.${k}`)}</option>)}
                    </select>
                </div>
            </div>

            <div className="field">
                <label htmlFor="message">{t('messageLabel')}</label>
                <textarea id="message" name="message" rows={6} value={values.message}
                    onChange={(e) => set('message', e.target.value)} aria-invalid={!!errors.message}
                    aria-describedby={`message-hint${errors.message ? ' message-error' : ''}`} required />
                <p id="message-hint" className="field-hint">{t('messageHint')}</p>
                {errors.message && <p id="message-error" className="field-error" role="alert">{err('message')}</p>}
            </div>

            {/* Honeypot: invisible to people, tempting to bots. */}
            <div className="hp" aria-hidden="true">
                <label htmlFor="website">Website</label>
                <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" value={values.website}
                    onChange={(e) => set('website', e.target.value)} />
            </div>

            <div className="field field-check">
                <input id="privacy" name="privacy" type="checkbox" checked={values.privacy}
                    onChange={(e) => set('privacy', e.target.checked)} aria-invalid={!!errors.privacy} aria-describedby={describe('privacy')} />
                <label htmlFor="privacy">
                    {t('privacyPrefix')} <Link href="/privacy" className="link">{t('privacyLink')}</Link> {t('privacySuffix')}
                </label>
                {errors.privacy && <p id="privacy-error" className="field-error" role="alert">{err('privacy')}</p>}
            </div>

            <div className="form-foot">
                <button type="submit" className="btn btn-primary" disabled={status === 'sending'}>
                    {status === 'sending' ? <><Loader2 className="spin" size={18} aria-hidden="true" /> {t('submitting')}</> : <>{t('submit')} <ArrowUpRight className="btn-icon" aria-hidden="true" /></>}
                </button>
                <div className="form-status" role="status" aria-live="polite">
                    {status === 'success' && <p className="status-ok">{t('success')}</p>}
                    {status === 'rateLimited' && <p className="status-error">{t('rateLimited')}</p>}
                    {status === 'error' && (
                        <p className="status-error">{t('error')} <a className="link" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
                    )}
                </div>
            </div>
        </form>
    );
}
