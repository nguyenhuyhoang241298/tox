import { fireEvent, render, screen } from '@testing-library/react'
import {
  Sidebar,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from './index'

test('SidebarTrigger toggles the sidebar state', () => {
  const { container } = render(
    <SidebarProvider>
      <Sidebar collapsible="icon">nội dung</Sidebar>
      <SidebarTrigger />
    </SidebarProvider>,
  )
  const state = () =>
    container.querySelector('[data-state]')?.getAttribute('data-state')
  expect(state()).toBe('expanded')
  fireEvent.click(screen.getByRole('button', { name: 'Mở/đóng thanh bên' }))
  expect(state()).toBe('collapsed')
})

test('active menu button exposes data-active', () => {
  render(
    <SidebarProvider>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton isActive>Trang chủ</SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarProvider>,
  )
  expect(screen.getByRole('button', { name: 'Trang chủ' })).toHaveAttribute(
    'data-active',
    'true',
  )
})
