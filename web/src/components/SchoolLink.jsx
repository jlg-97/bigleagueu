import { createContext, useContext } from 'react';

// School -> its page (/ohio-state), for schools that have one (data/home.json, written at deploy time).
export const SchoolPages = createContext({});
export const useSchoolPage = () => {
  const pages = useContext(SchoolPages);
  return (name) => (Object.hasOwn(pages, name) ? `/${pages[name]}` : null);
};

// A school's name, linked to its page. Plain text for schools without one.
export default function SchoolLink({ name, className = 'school-link', children }) {
  const href = useSchoolPage()(name);
  const label = children ?? name;
  if (!href) return label;
  // Rows and tiles around the name can have their own click; the name always wins.
  return <a className={className} href={href} data-track="school_page" onClick={(e) => e.stopPropagation()}>{label}</a>;
}
