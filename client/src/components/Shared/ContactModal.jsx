import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import './ContactModal.css';

// ── CONTACT OPTIONS ── fill in your real details. An option with an empty value is hidden.
export const CONTACT = {
  whatsapp: '19167506452',
  messenger: 'p/Global-Customs-100075705472987',
  instagram: 'global_customs_us',
  phone: '+19167506452',
  email: 'globalcustoms77@gmail.com',
};

const makeIcon = (children) => {
  const Icon = ({ size = 24, strokeWidth = 2, color = 'currentColor' } = {}) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
  );
  return Icon;
};
const CloseIcon = makeIcon(<><path d="M18 6L6 18" /><path d="M6 6l12 12" /></>);
const ChevronRightIcon = makeIcon(<path d="M9 18l6-6-6-6" />);
const MessageCircleIcon = makeIcon(<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />);
const MessageSquareIcon = makeIcon(<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />);
const MailIcon = makeIcon(<><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></>);
const PhoneIcon = makeIcon(<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />);
const InstagramIcon = makeIcon(<><rect x="2" y="2" width="20" height="20" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.5 6.5h.01" /></>);

export default function ContactModal({ open, onClose, productName }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  if (!open) return null;

  const msg = `Hi! I have a question about "${productName}".`;
  const page = typeof window !== 'undefined' ? window.location.href : '';
  const tel = String(CONTACT.phone || '').replace(/[^\d+]/g, '');
  const waNumber = String(CONTACT.whatsapp || '').replace(/\D/g, '');

  const options = [
    waNumber && { key: 'wa', title: 'WhatsApp', sub: 'Chat with us', color: '#25D366', icon: MessageCircleIcon, external: true,
      href: `https://wa.me/${waNumber}?text=${encodeURIComponent(`${msg}\n${page}`)}` },
    CONTACT.messenger && { key: 'ms', title: 'Facebook Messenger', sub: 'Message our page', color: '#0084ff', icon: MessageCircleIcon, external: true,
      href: `https://m.me/${CONTACT.messenger}` },
    CONTACT.instagram && { key: 'ig', title: 'Instagram', sub: 'Message us on Instagram', color: '#e1306c', icon: InstagramIcon, external: true,
      href: `https://ig.me/m/${CONTACT.instagram}` },
    tel && { key: 'sms', title: 'Text', sub: CONTACT.phone, color: '#0ea5e9', icon: MessageSquareIcon,
      href: `sms:${tel}?&body=${encodeURIComponent(msg)}` },
    CONTACT.email && { key: 'em', title: 'Email', sub: CONTACT.email, color: '#f97316', icon: MailIcon,
      href: `mailto:${CONTACT.email}?subject=${encodeURIComponent(`Question about ${productName}`)}&body=${encodeURIComponent(`${msg}\n${page}`)}` },
    tel && { key: 'call', title: 'Call', sub: CONTACT.phone, color: '#0f172a', icon: PhoneIcon,
      href: `tel:${tel}` },
  ].filter(Boolean);

  return createPortal(
    <div className="tc-contact-overlay" onClick={onClose}>
      <div className="tc-contact" role="dialog" aria-modal="true" aria-label="Talk to our team" onClick={(e) => e.stopPropagation()}>
        <div className="tc-contact-head">
          <div>
            <h3>Talk to our team</h3>
            <p>Choose how you'd like to reach us.</p>
          </div>
          <button className="tc-x" onClick={onClose} aria-label="Close"><CloseIcon size={18} /></button>
        </div>

        {options.length === 0 && <p style={{ fontSize: 14, color: '#64748b' }}>Contact options aren't set up yet.</p>}

        {options.map((o) => (
          <a key={o.key} className="tc-contact-row" href={o.href} {...(o.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            <span className="tc-contact-ic" style={{ background: o.color }}><o.icon size={20} /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="t" style={{ display: 'block' }}>{o.title}</span>
              <span className="s" style={{ display: 'block' }}>{o.sub}</span>
            </span>
            <ChevronRightIcon size={18} color="#94a3b8" />
          </a>
        ))}
      </div>
    </div>,
    document.body
  );
}