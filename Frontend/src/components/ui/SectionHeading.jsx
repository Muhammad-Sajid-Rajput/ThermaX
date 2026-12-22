import { clsx } from 'clsx';
const SectionHeading = ({
  title,
  subtitle,
  description,
  eyebrow,
  className = '',
  size = 'md',
  ...props
}) => {
  const baseClasses = 'font-semibold text-gray-900';
  const sizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
    xl: 'text-3xl',
  };
  const titleClasses = clsx(baseClasses, sizes[size]);
  const body = description ?? subtitle;
  return (
    <div className={className} {...props}>
      {eyebrow && <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">{eyebrow}</p>}
      <h2 className={titleClasses}>{title}</h2>
      {body && <p className="text-gray-600 mt-1 text-sm">{body}</p>}
    </div>
  );
};
export default SectionHeading;
