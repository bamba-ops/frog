export default function ClubTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="animate-frog-page-in">{children}</div>;
}
