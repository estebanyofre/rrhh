import type { Metadata } from "next";
import { NoEncontrado } from "@/components/acceso/NoEncontrado";

export const metadata: Metadata = {
  title: "No encontrado",
};

export default function NoEncontradoPage() {
  return <NoEncontrado />;
}
