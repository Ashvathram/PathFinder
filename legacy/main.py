import pygame
import math
import time
import asyncio
from queue import PriorityQueue

# For browser API calls via JS bridge (Pygbag)
try:
    import js
except ImportError:
    js = None  # Running locally, no JS bridge available

pygame.init()

WIDTH = 800
WIN = pygame.display.set_mode((WIDTH, WIDTH))
pygame.display.set_caption("Pathfinding Visualizer (A* & Dijkstra, Weighted Nodes, Waypoints)")

# Colors
RED = (255, 0, 0)
GREEN = (0, 255, 0)
BLUE = (0, 0, 255)
YELLOW = (255, 255, 0)
WHITE = (255, 255, 255)
BLACK = (0, 0, 0)
PURPLE = (128, 0, 128)
ORANGE = (255, 165, 0)
GREY = (128, 128, 128)
TURQUOISE = (64, 224, 208)
WAYPOINT_COLOR = (255, 105, 180)
WEIGHT_COLOR = (100, 100, 255)

# Backend URL - set to your Render deployment URL
BACKEND_URL = "https://finegaming.onrender.com/api"

# Spot class represents each cell in the grid
class Spot:
    def __init__(self, row, col, width, total_rows):
        self.row = row
        self.col = col
        self.x = row * width
        self.y = col * width
        self.color = WHITE
        self.neighbors = []
        self.width = width
        self.total_rows = total_rows
        self.weight = 1
        self.is_waypoint = False

    def get_pos(self):
        return self.row, self.col

    def is_closed(self):
        return self.color == RED

    def is_open(self):
        return self.color == GREEN

    def is_barrier(self):
        return self.color == BLACK

    def is_start(self):
        return self.color == ORANGE

    def is_end(self):
        return self.color == TURQUOISE

    def reset(self):
        self.color = WHITE
        self.weight = 1
        self.is_waypoint = False

    def make_start(self):
        self.color = ORANGE

    def make_closed(self):
        self.color = RED

    def make_open(self):
        self.color = GREEN

    def make_barrier(self):
        self.color = BLACK

    def make_end(self):
        self.color = TURQUOISE

    def make_path(self):
        self.color = PURPLE

    def make_waypoint(self):
        self.is_waypoint = True
        self.color = WAYPOINT_COLOR

    def make_weighted(self):
        self.weight = 5
        self.color = WEIGHT_COLOR

    def draw(self, win):
        pygame.draw.rect(win, self.color, (self.x, self.y, self.width, self.width))

    def update_neighbors(self, grid):
        self.neighbors = []
        if self.row < self.total_rows - 1 and not grid[self.row + 1][self.col].is_barrier():
            self.neighbors.append(grid[self.row + 1][self.col])
        if self.row > 0 and not grid[self.row - 1][self.col].is_barrier():
            self.neighbors.append(grid[self.row - 1][self.col])
        if self.col < self.total_rows - 1 and not grid[self.row][self.col + 1].is_barrier():
            self.neighbors.append(grid[self.row][self.col + 1])
        if self.col > 0 and not grid[self.row][self.col - 1].is_barrier():
            self.neighbors.append(grid[self.row][self.col - 1])

    def __lt__(self, other):
        return False

# Heuristic function for A* (Manhattan distance)
def h(p1, p2):
    x1, y1 = p1
    x2, y2 = p2
    return abs(x1 - x2) + abs(y1 - y2)

# Reconstruct the path from end to start
def reconstruct_path(came_from, current, draw):
    path_length = 0
    while current in came_from:
        current = came_from[current]
        if not current.is_start() and not current.is_end() and not current.is_waypoint:
            current.make_path()
            path_length += 1
        draw()
    return path_length

# A* Algorithm
def astar_algorithm(draw, grid, start, end):
    count = 0
    open_set = PriorityQueue()
    open_set.put((0, count, start))
    came_from = {}
    g_score = {spot: float("inf") for row in grid for spot in row}
    g_score[start] = 0
    f_score = {spot: float("inf") for row in grid for spot in row}
    f_score[start] = h(start.get_pos(), end.get_pos())
    open_set_hash = {start}
    visited_nodes = 0
    start_time = time.time()

    while not open_set.empty():
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                pygame.quit()
                quit()

        current = open_set.get()[2]
        open_set_hash.remove(current)
        visited_nodes += 1

        if current == end:
            path_length = reconstruct_path(came_from, end, draw)
            end.make_end()
            elapsed_time = time.time() - start_time
            return True, elapsed_time, path_length, visited_nodes

        for neighbor in current.neighbors:
            temp_g_score = g_score[current] + neighbor.weight
            if temp_g_score < g_score[neighbor]:
                came_from[neighbor] = current
                g_score[neighbor] = temp_g_score
                f_score[neighbor] = temp_g_score + h(neighbor.get_pos(), end.get_pos())
                if neighbor not in open_set_hash:
                    count += 1
                    open_set.put((f_score[neighbor], count, neighbor))
                    open_set_hash.add(neighbor)
                    neighbor.make_open()

        draw()

        if current != start and not current.is_waypoint:
            current.make_closed()

    elapsed_time = time.time() - start_time
    return False, elapsed_time, 0, visited_nodes

# Dijkstra's Algorithm
def dijkstra_algorithm(draw, grid, start, end):
    count = 0
    open_set = PriorityQueue()
    open_set.put((0, count, start))
    came_from = {}
    g_score = {spot: float("inf") for row in grid for spot in row}
    g_score[start] = 0
    open_set_hash = {start}
    visited_nodes = 0
    start_time = time.time()

    while not open_set.empty():
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                pygame.quit()
                quit()

        current = open_set.get()[2]
        open_set_hash.remove(current)
        visited_nodes += 1

        if current == end:
            path_length = reconstruct_path(came_from, end, draw)
            end.make_end()
            elapsed_time = time.time() - start_time
            return True, elapsed_time, path_length, visited_nodes

        for neighbor in current.neighbors:
            temp_g_score = g_score[current] + neighbor.weight
            if temp_g_score < g_score[neighbor]:
                came_from[neighbor] = current
                g_score[neighbor] = temp_g_score
                if neighbor not in open_set_hash:
                    count += 1
                    open_set.put((g_score[neighbor], count, neighbor))
                    open_set_hash.add(neighbor)
                    neighbor.make_open()

        draw()

        if current != start and not current.is_waypoint:
            current.make_closed()

    elapsed_time = time.time() - start_time
    return False, elapsed_time, 0, visited_nodes

# Create grid of Spots
def make_grid(rows, width):
    grid = []
    gap = width // rows
    for i in range(rows):
        grid.append([])
        for j in range(rows):
            spot = Spot(i, j, gap, rows)
            grid[i].append(spot)
    return grid

# Draw grid lines
def draw_grid(win, rows, width):
    gap = width // rows
    for i in range(rows):
        pygame.draw.line(win, GREY, (0, i * gap), (width, i * gap))
        for j in range(rows):
            pygame.draw.line(win, GREY, (j * gap, 0), (j * gap, width))

# Draw everything: grid, buttons, stats
def draw_all(win, grid, rows, width, show_stats_button, algo_button, stats, current_algo):
    win.fill(WHITE)
    for row in grid:
        for spot in row:
            spot.draw(win)
    draw_grid(win, rows, width)
    show_stats_button.draw(win)
    algo_button.draw(win)
    font = pygame.font.SysFont('Arial', 20)
    algo_text = font.render(f"Algorithm: {current_algo}", True, (0, 0, 0))
    win.blit(algo_text, (20, 20))
    if stats["show_stats"]:
        font = pygame.font.SysFont('Arial', 24)
        lines = [
            f"Time: {stats['elapsed_time']:.4f} s",
            f"Shortest Path: {stats['path_length']} blocks",
            f"Blocks Visited: {stats['visited_nodes']}"
        ]
        for i, line in enumerate(lines):
            text = font.render(line, True, (0, 0, 0))
            win.blit(text, (width - 300, 80 + i * 30))
    pygame.display.update()

# Get grid position from mouse click
def get_clicked_pos(pos, rows, width):
    gap = width // rows
    y, x = pos
    row = y // gap
    col = x // gap
    return row, col

# Button class for UI buttons
class Button:
    def __init__(self, x, y, w, h, text, action=None):
        self.rect = pygame.Rect(x, y, w, h)
        self.color = (180, 180, 180)
        self.hover_color = (150, 150, 250)
        self.text = text
        self.action = action
        self.font = pygame.font.SysFont('Arial', 20)
        self.is_hovered = False

    def draw(self, win):
        mouse_pos = pygame.mouse.get_pos()
        self.is_hovered = self.rect.collidepoint(mouse_pos)
        color = self.hover_color if self.is_hovered else self.color
        pygame.draw.rect(win, color, self.rect)
        text_surf = self.font.render(self.text, True, (0, 0, 0))
        text_rect = text_surf.get_rect(center=self.rect.center)
        win.blit(text_surf, text_rect)

    def is_clicked(self, event):
        if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
            if self.rect.collidepoint(event.pos):
                if self.action:
                    self.action()
                return True
        return False

# Run pathfinding through all waypoints
def run_pathfinding_with_waypoints(draw, grid, points, algo_func):
    total_path_length = 0
    total_visited = 0
    total_time = 0
    for i in range(len(points) - 1):
        for row in grid:
            for spot in row:
                spot.update_neighbors(grid)
        found, elapsed_time, path_length, visited_nodes = algo_func(
            draw, grid, points[i], points[i+1]
        )
        total_path_length += path_length
        total_visited += visited_nodes
        total_time += elapsed_time
        if not found:
            break
    return found, total_time, total_path_length, total_visited

# Async functions to communicate with backend API (save/load grid)

async def save_grid_to_backend(grid_data, grid_id):
    payload = {"id": grid_id, "data": grid_data}
    if js:
        response = await js.fetch(
            f"{BACKEND_URL}/save",
            {
                "method": "POST",
                "body": js.JSON.stringify(payload),
                "headers": {"Content-Type": "application/json"}
            }
        )
        result = await response.json()
        print("Saved:", result)
    else:
        import requests
        r = requests.post(f"{BACKEND_URL}/save", json=payload)
        print("Saved:", r.json())

async def load_grid_from_backend(grid_id):
    if js:
        response = await js.fetch(f"{BACKEND_URL}/load/{grid_id}")
        result = await response.json()
        print("Loaded:", result)
        return result.get("data")
    else:
        import requests
        r = requests.get(f"{BACKEND_URL}/load/{grid_id}")
        print("Loaded:", r.json())
        return r.json().get("data")

# Serialize grid state for saving
def serialize_grid(grid):
    return [
        [
            {
                "color": spot.color,
                "weight": spot.weight,
                "is_waypoint": spot.is_waypoint
            }
            for spot in row
        ]
        for row in grid
    ]

# Deserialize grid state for loading
def deserialize_grid(grid, data):
    for i, row in enumerate(grid):
        for j, spot in enumerate(row):
            cell = data[i][j]
            spot.color = tuple(cell["color"])
            spot.weight = cell["weight"]
            spot.is_waypoint = cell["is_waypoint"]

# Main async event loop
async def main(win, width):
    ROWS = 50
    grid = make_grid(ROWS, width)
    start = None
    end = None
    waypoints = []
    run = True
    stats = {
        "elapsed_time": 0,
        "path_length": 0,
        "visited_nodes": 0,
        "show_stats": False
    }
    current_algo = "A*"
    algo_func = astar_algorithm

    def show_stats_action():
        stats["show_stats"] = not stats["show_stats"]

    def toggle_algo_action():
        nonlocal current_algo, algo_func
        if current_algo == "A*":
            current_algo = "Dijkstra"
            algo_func = dijkstra_algorithm
        else:
            current_algo = "A*"
            algo_func = astar_algorithm

    show_stats_button = Button(width - 180, 20, 160, 40, "Show/Hide Stats", show_stats_action)
    algo_button = Button(width - 180, 70, 160, 40, "Toggle Algorithm", toggle_algo_action)

    grid_id = "default"  # You can expand to prompt user for ID

    while run:
        draw_all(win, grid, ROWS, width, show_stats_button, algo_button, stats, current_algo)
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                run = False

            if show_stats_button.is_clicked(event):
                continue
            if algo_button.is_clicked(event):
                continue

            if pygame.mouse.get_pressed()[0]:  # LEFT click
                pos = pygame.mouse.get_pos()
                if show_stats_button.rect.collidepoint(pos) or algo_button.rect.collidepoint(pos):
                    continue
                row, col = get_clicked_pos(pos, ROWS, width)
                if row >= ROWS or col >= ROWS:
                    continue
                spot = grid[row][col]
                keys = pygame.key.get_pressed()
                if keys[pygame.K_w]:
                    if not spot.is_start() and not spot.is_end() and not spot.is_barrier() and not spot.is_waypoint:
                        spot.make_weighted()
                elif keys[pygame.K_q]:
                    if not spot.is_start() and not spot.is_end() and not spot.is_barrier() and not spot.is_waypoint:
                        spot.make_waypoint()
                        waypoints.append(spot)
                elif not start and spot != end:
                    start = spot
                    start.make_start()
                elif not end and spot != start:
                    end = spot
                    end.make_end()
                elif spot != end and spot != start:
                    spot.make_barrier()

            elif pygame.mouse.get_pressed()[2]:  # RIGHT click
                pos = pygame.mouse.get_pos()
                row, col = get_clicked_pos(pos, ROWS, width)
                if row >= ROWS or col >= ROWS:
                    continue
                spot = grid[row][col]
                if spot.is_waypoint:
                    waypoints.remove(spot)
                    spot.reset()
                if spot == start:
                    start = None
                elif spot == end:
                    end = None
                spot.reset()

            if event.type == pygame.KEYDOWN:
                if event.key == pygame.K_SPACE and start and end:
                    points = [start] + waypoints + [end]
                    found, elapsed_time, path_length, visited_nodes = run_pathfinding_with_waypoints(
                        lambda: draw_all(win, grid, ROWS, width, show_stats_button, algo_button, stats, current_algo),
                        grid, points, algo_func
                    )
                    stats["elapsed_time"] = elapsed_time
                    stats["path_length"] = path_length
                    stats["visited_nodes"] = visited_nodes
                    stats["show_stats"] = False

                if event.key == pygame.K_c:
                    start = None
                    end = None
                    waypoints = []
                    grid = make_grid(ROWS, width)
                    stats["elapsed_time"] = 0
                    stats["path_length"] = 0
                    stats["visited_nodes"] = 0
                    stats["show_stats"] = False

                if event.key == pygame.K_s:
                    # Save grid to backend
                    data = serialize_grid(grid)
                    await save_grid_to_backend(data, grid_id)

                if event.key == pygame.K_l:
                    # Load grid from backend
                    loaded = await load_grid_from_backend(grid_id)
                    if loaded:
                        deserialize_grid(grid, loaded)

        await asyncio.sleep(0)  # Yield to event loop for Pygbag compatibility

    pygame.quit()

if __name__ == "__main__":
    asyncio.run(main(WIN, WIDTH))
