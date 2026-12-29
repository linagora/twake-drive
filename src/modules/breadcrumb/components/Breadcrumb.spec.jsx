import { fireEvent, render } from '@testing-library/react'
import React from 'react'

import Breadcrumb from './Breadcrumb'
import { TestI18n } from 'test/components/AppLike'
import { dummyBreadcrumbPathWithRootLarge } from 'test/dummies/dummyBreadcrumbPath'

describe('Breadcrumbs', () => {
  const dummyPath = dummyBreadcrumbPathWithRootLarge()

  const setup = ({ path, inlined, onBreadcrumbClick } = {}) => {
    return render(
      <TestI18n>
        <Breadcrumb
          path={path}
          inlined={inlined}
          onBreadcrumbClick={onBreadcrumbClick}
        />
      </TestI18n>
    )
  }

  describe('events', () => {
    it('should close once a folder of the path is clicked', () => {
      const { container } = setup({
        path: dummyPath,
        onBreadcrumbClick: jest.fn()
      })
      fireEvent.click(container.querySelector('.fil-path-current'))

      fireEvent.click(container.querySelector('.fil-path-link'))

      expect(container.querySelector('.deployed')).toBe(null)
    })

    it('should toggle deploy on click on current', () => {
      // Given
      document.addEventListener = jest.fn()

      // Given
      const { container } = setup({ path: dummyPath })

      // When
      fireEvent.click(container.querySelector('.fil-path-current'))

      // Then
      expect(container.querySelector('.deployed')).toBeInTheDocument()
      expect(document.addEventListener).toHaveBeenCalledWith(
        'mousedown',
        expect.any(Function)
      )
    })

    it('should close menu', () => {
      // Given
      document.removeEventListener = jest.fn()
      const { container } = setup({ path: dummyPath })
      fireEvent.click(container.querySelector('.fil-path-current'))

      expect(container.querySelector('.deployed')).toBeInTheDocument()

      // When
      fireEvent.click(container.querySelector('.fil-path-current'))

      // Then
      expect(container.querySelector('.deployed')).not.toBeInTheDocument()
    })
  })
})
