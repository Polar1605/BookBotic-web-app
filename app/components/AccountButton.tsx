"use client";

import { UserButton } from "@clerk/nextjs";

export default function AccountButton({ size }: { size: number }) {
  return (
    <UserButton
      appearance={{
        elements: {
          userButtonAvatarBox: {
            width: size,
            height: size,
            background: "#0b5ce0 url(/page-field.jpg) center / cover",
          },
          userButtonAvatarImage: { display: "none" },
        },
      }}
    />
  );
}
