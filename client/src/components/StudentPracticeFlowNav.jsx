import { NavLink } from "react-router-dom";

const stepLinkClass = ({ isActive }) =>
  `rounded-full px-4 py-2 text-sm font-medium transition ${
    isActive
      ? "bg-brand-primary/20 text-brand-text ring-1 ring-brand-primary/30"
      : "text-brand-muted hover:bg-white/5 hover:text-brand-text"
  }`;

function StudentPracticeFlowNav() {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-2 shadow-sm shadow-black/10">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-brand-accent">
            Student Practice Flow
          </p>
          <p className="mt-1 text-xs text-brand-muted">
            Move through setup, interview, and feedback in one streamlined flow.
          </p>
        </div>

        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto rounded-full border border-white/10 bg-brand-bg/40 p-1">
          <NavLink to="/student/intake" className={stepLinkClass} end>
            Setup
          </NavLink>
          <NavLink to="/student/interview" className={stepLinkClass}>
            Interview
          </NavLink>
          <NavLink to="/student/results" className={stepLinkClass}>
            Feedback
          </NavLink>
        </div>
      </div>
    </div>
  );
}

export default StudentPracticeFlowNav;