import { siteConfig } from "../data/site-config";

export function SocialLinks() {
  const links = [
    { name: "LinkedIn", href: siteConfig.linkedin, image: "/images/linkedin.svg" },
    { name: "Facebook", href: siteConfig.facebook, image: "/images/facebook.svg" },
  ].filter(({ href }) => Boolean(href));

  if (!links.length) return null;

  return (
    <div className="public-social-links">
      {links.map(({ name, href, image }) => (
        <a
          key={name}
          className="public-social-link"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Follow-Up Insurance sur ${name} (nouvel onglet)`}
        >
          <img src={image} width={28} height={28} alt="" />
        </a>
      ))}
    </div>
  );
}
