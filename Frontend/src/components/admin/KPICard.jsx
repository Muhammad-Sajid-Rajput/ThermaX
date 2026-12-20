const KPICard = ({
  title,
  value,
  change,
  icon: Icon,
  color = 'green', // 'red' | 'orange' | 'green' | 'blue' | 'purple' (last two render slate)
  trend,
  onClick,
}) => {
  const colorConfigs = {
    red: { text: 'text-red-700' },
    orange: { text: 'text-orange-700' },
    green: { text: 'text-green-700' },
    blue: { text: 'text-slate-600' },
    purple: { text: 'text-slate-600' },
  };
  const config = colorConfigs[color] || colorConfigs.green;
  // A clickable card is a real button, so it is keyboard operable and
  // announced as an action. A static card stays a plain div.
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      {...(onClick ? { type: 'button', onClick } : {})}
      className={`
relative overflow-hidden rounded-md border p-4 bg-white text-left w-full
border-slate-200 transition-colors duration-200
${onClick ? 'cursor-pointer hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700' : ''}`}
    >
      <div className="relative z-10">
        <div className="flex items-start justify-between gap-2 mb-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-600 leading-snug break-words">
              {title}
            </p>
            <p className="text-2xl font-semibold text-slate-900 mt-1 break-words">
              {value}
            </p>
          </div>
          {Icon && (
            <div
              className={`shrink-0 ${config.text}`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
          )}
        </div>
        {change && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm font-medium break-words text-slate-600">
              {change}
            </span>
            {trend && <span className="text-xs text-slate-500">{trend}</span>}
          </div>
        )}
      </div>
    </Wrapper>
  );
};
export default KPICard;
