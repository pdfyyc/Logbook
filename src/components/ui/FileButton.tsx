import { useRef, type ReactNode } from "react"
import { Button } from "./Button"

interface Props {
  accept: string
  onFile: (file: File) => void
  children: ReactNode
}

/** A file picker opened by a real button, so the keyboard can reach it. */
export function FileButton({ accept, onFile, children }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onFile(file)
          e.target.value = ""
        }}
      />
      <Button type="button" variant="secondary" onClick={() => inputRef.current?.click()}>
        {children}
      </Button>
    </>
  )
}
