import type { Mode } from './common'
const ink = '#1a1b29'
export const palette = ['#ffdc58', '#cbb5ff', '#a1e8bf', '#ffad96', '#a4d6ff', '#ffbdda']
export function Face({ seat = 0 }: { seat?: number }) {
  const colors = [ink, '#ffac56', '#fff5d4', '#9a97d8', '#9b6956', '#fff']
  const dark = seat % 6 === 0 || seat % 6 === 4
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64">
      <path
        d="M6 31 5 10Q5 4 11 7L24 15Q32 13 40 15L53 7Q59 4 59 10L58 31C67 68 -3 68 6 31"
        fill={colors[seat % 6]}
        stroke={ink}
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {seat >= 6 && <path fill="#fd8d83" d="M12 14L18 17L11 22M52 14L46 17L53 22" />}
      <g fill={dark ? '#ffdf6c' : 'white'} stroke={ink} strokeWidth={2}>
        <ellipse cx="21" cy="33" rx="9" ry="10" />
        <ellipse cx="43" cy="33" rx="9" ry="10" />
      </g>
      <g fill={ink}>
        <ellipse cx="23" cy="33" rx="3.6" ry="6" />
        <ellipse cx="45" cy="33" rx="3.6" ry="6" />
      </g>
      <path d="M28 44H36L32 48Z" fill={dark ? '#ffa08d' : ink} />
    </svg>
  )
}
export function Star({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 44 48">
      <path
        d="M22 2C24 17 26 20 42 24C27 27 25 30 22 46C19 30 17 27 2 24C17 21 19 19 22 2Z"
        fill="currentColor"
        stroke={ink}
        strokeWidth={2.6}
        strokeLinejoin="round"
      />
    </svg>
  )
}
function Kit({
  color = ink,
  eyes = 'open',
}: {
  color?: string
  eyes?: 'open' | 'happy' | 'shh' | 'glasses'
}) {
  const dark = color === ink
  return (
    <g stroke={ink} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
      <path
        fill={color}
        d="M16 41 Q15 29 19 11 Q20 6 25 9 L40 20 Q49 18 60 20 L76 8 Q81 5 82 12 Q85 26 84 41 Q94 70 53 73 Q8 74 16 41Z"
      />
      {color === '#ffad59' && (
        <path d="M42 22L43 28M50 21V30M58 22L57 28" stroke="#d8712e" strokeWidth={4} />
      )}
      {eyes === 'happy' ? (
        <path d="M29 45Q36 33 42 45M58 45Q64 33 71 45" stroke={dark ? 'white' : ink} fill="none" />
      ) : (
        <>
          <g fill={dark ? '#ffdc58' : 'white'} strokeWidth={eyes === 'glasses' ? 4 : 2.6}>
            <circle cx="36" cy="43" r={eyes === 'glasses' ? 13 : 10} />
            <circle cx="65" cy="43" r={eyes === 'glasses' ? 13 : 10} />
          </g>
          <path strokeWidth="7" d="M38 41L38 46M67 41L67 46" />
          {eyes === 'glasses' && <path d="M48 41H53M22 40H16M78 40H84" />}
        </>
      )}
      <path d="M48 54H52L50 56Z" stroke={dark ? '#ffaea3' : ink} />
      {eyes !== 'shh' && (
        <path
          d="M43 59Q47 63 50 58Q54 63 58 59"
          stroke={dark ? 'white' : ink}
          strokeWidth="2.2"
          fill="none"
        />
      )}
      <path d="M6 48L16 50M6 57L16 55M84 50L94 48M84 55L94 57" />
    </g>
  )
}
export function ModeArt({ id }: { id: Mode }) {
  return (
    <svg
      className="mode-art"
      aria-hidden="true"
      viewBox="0 0 128 100"
      stroke={ink}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="3.2"
    >
      {id === 'classic' ? (
        <>
          <g transform="translate(8 10) rotate(-7 50 50)">
            <Kit />
          </g>
          <path d="M91 65L111 85" strokeWidth={13} />
          <path d="M91 65L111 85" stroke="#ff8f73" strokeWidth={7} />
          <circle cx="78" cy="51" r="21" fill="#c2e9ff" strokeWidth={4} />
          <ellipse cx="77" cy="50" rx="11" ry="13" fill="#ffdb5a" />
          <ellipse cx="79" cy="50" rx="4" ry="7" />
          <path d="M66 43L71 38M90 11L94 4M100 21L109 18" stroke="white" strokeWidth="4" />
        </>
      ) : id === 'same' ? (
        <>
          <g transform="translate(-4 23) rotate(-12 40 40) scale(.81)">
            <Kit color="#fffaf0" eyes="happy" />
          </g>
          <g transform="translate(51 21) rotate(10 40 40) scale(.81)">
            <Kit eyes="happy" />
          </g>
          <path fill="#ff897c" d="M63 28C30 11 57 -2 64 12C75 -3 94 14 63 28Z" />
        </>
      ) : id === 'silent' ? (
        <>
          <g transform="translate(12 13) rotate(6 50 50)">
            <Kit color="#ffad59" eyes="shh" />
          </g>
          <path d="M46 90Q40 74 50 68Q52 49 60 57L64 70Q72 68 75 76Q78 85 70 91Z" fill="#fffbeb" />
          <path d="M53 78V72M63 78L64 71" />
          <path d="M88 24Q81 4 104 4Q125 4 122 18Q121 30 100 28L90 34Z" fill="white" />
          <path d="M96 17h.1m8 0h.1m8 0h.1" strokeWidth="4.4" />
        </>
      ) : id === 'phone' ? (
        <>
          <g transform="translate(19 12) rotate(6 50 50)">
            <Kit color="#fffdf5" />
          </g>
          <path d="M36 78C44 108 59 79 48 83C40 86 70 109 74 77" fill="none" />
          <path
            d="M34 14Q9 18 11 53Q12 79 34 82Q44 81 42 67L38 58Q34 54 27 57Q21 45 28 34L37 35Q44 34 44 21Q43 13 34 14Z"
            fill="#c6afff"
          />
          <path d="M101 13l8-8M106 23l11-2" />
        </>
      ) : (
        <>
          <g transform="translate(5 7) rotate(-4 50 50)">
            <Kit color="#ffad59" eyes="glasses" />
          </g>
          <path d="M48 82L37 74V90Z M49 82L60 74V90Z" fill="#ff8572" />
          <g transform="rotate(12 94 71)">
            <rect x="76" y="46" width="39" height="46" rx="5" fill="#fffdef" />
            <path d="M84 59h20M84 68h15M84 77h17" />
          </g>
        </>
      )}
    </svg>
  )
}
