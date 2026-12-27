import './style.css';
import './address.css';
import './demo.css';
import type { ReactNode } from 'react';
export const metadata = { title:'Twiggy Genie | Food, thoughtfully ordered', description:'Explore menus and build an order with Genie.' };
export default function Layout({ children }: {children:ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
