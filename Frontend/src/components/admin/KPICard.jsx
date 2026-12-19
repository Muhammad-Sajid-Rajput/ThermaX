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
    red: {
      bg: 'bg-red-50',
      border: 'border-red-200',
      iconBg: 'bg-red-100',
      iconColor: 'text-red-700',
      text: 'text-red-600',
    },
    orange: {
      bg: 'bg-orange-50',
      border: 'border-orange-200',
      iconBg: 'bg-orange-100',
      iconColor: 'text-orange-700',
      text: 'text-orange-600',
    },
    green: {
      bg: 'bg-green-50',
      border: 'border-green-200',
      iconBg: 'bg-green-100',
      iconColor: 'text-green-700',
      text: 'text-green-700',
    },
    // Neutral slate for non-heat counts; heat states keep red/orange.
    blue: {
      bg: 'bg-slate-50',
      border: 'border-slate-200',
      iconBg: 'bg-slate-100',
      iconColor: 'text-slate-600',
      text: 'text-slate-700',
    },
    purple: {
      bg: 'bg-slate-50',
      border: 'border-slate-200',
      iconBg: 'bg-slate-100',
      iconColor: 'text-slate-600',
      text: 'text-slate-700',
    },
  };
  const config = colorConfigs[color] || colorConfigs.green;
  // A clickable card is a real button, so it is keyboard operable and
  // announced as an action. A static card stays a plain div.
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      {...(onClick ? { type: 'button', onClick } : {})}
      className={`
relative overflow-hidden rounded-xl border p-4 sm:p-6 bg-white text-left w-full
${config.border}
shadow-xs transition-colors duration-200
${onClick ? 'cursor-pointer hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700' : ''}`}
    >
      <div className="relative z-10">
        <div className="flex items-start justify-between gap-2 mb-4">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-medium text-slate-600 uppercase tracking-wider leading-snug break-words">
              {title}
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tracking-tight break-words">
              {value}
            </p>
          </div>
          {Icon && (
            <div
              className={`p-2.5 sm:p-3 rounded-xl ${config.iconBg} ${config.iconColor} shrink-0`}
            >
              <Icon className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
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
