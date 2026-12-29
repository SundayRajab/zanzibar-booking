"use client"

import { useState } from "react"

type ListingImageProps = {
  images?: string[] | null
  title: string
  className?: string
}

export default function ListingImage({ images, title, className = '' }: ListingImageProps) {
  const image = images?.find((value) => typeof value === 'string' && value.trim() !== '')
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const imageIsAvailable = image && failedImage !== image

  return (
    <div className={`overflow-hidden bg-zinc-100 dark:bg-zinc-800 ${className}`}>
      {imageIsAvailable ? (
        <img src={image} alt={title} className="h-full w-full object-cover" onError={() => setFailedImage(image)} />
      ) : (
        <div className="flex h-full items-center justify-center px-4 text-center text-sm text-zinc-600 dark:text-zinc-300">
          Photo not provided
        </div>
      )}
    </div>
  )
}
