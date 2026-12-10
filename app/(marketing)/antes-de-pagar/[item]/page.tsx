import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConsentForm } from "@/components/checkout/ConsentForm";
import { CHECKOUT_ITEMS, isCheckoutItem } from "@/lib/checkout/consent";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Antes de continuar", robots: { index: false } };

export function generateStaticParams() {
  return CHECKOUT_ITEMS.map((item) => ({ item }));
}

/** The consent form on its own page: where the buttons lead without JavaScript. */
export default async function BeforePaying({ params }: { params: Promise<{ item: string }> }) {
  const { item } = await params;
  if (!isCheckoutItem(item)) notFound();
  return (
    <div className={styles.sky}>
      <ConsentForm item={item} titleId="antes-titulo" />
    </div>
  );
}
